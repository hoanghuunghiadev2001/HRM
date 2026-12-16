// Rút đề xuất + thông báo cho người liên quan
//  - Chưa duyệt xong: người đề xuất / người tạo hộ / Admin rút được (lý do không bắt buộc)
//  - Đề xuất xe (nội bộ + GSM): người được Admin global cấp "Quyền rút đề xuất xe"
//    rút được trong phạm vi chi nhánh, KỂ CẢ KHI ĐÃ DUYỆT — bắt buộc nhập lý do,
//    không rút được đề xuất đã thanh toán. Lịch xe đã giữ tự giải phóng.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import jwt from "jsonwebtoken";
import { prisma } from "@/lib/prisma";
import { EmailService } from "@/lib/email-prososal-service";
import {
  getVehicleCancelScope,
  inVehicleCancelScope,
  isVehicleProposal,
} from "@/lib/proposal-cancel-access";
import type { ProposalStatus } from "../../../../../../generated/prisma";

const JWT_SECRET = process.env.JWT_SECRET || "your-secret-key";
const OPEN = ["pending_signatures", "waiting_approval"] as const;

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  let user: { id: number; role: string };
  try {
    const token = req.cookies.get("token-hrm")?.value;
    if (!token) throw new Error();
    user = jwt.verify(token, JWT_SECRET) as typeof user;
  } catch {
    return NextResponse.json({ error: "Vui lòng đăng nhập" }, { status: 401 });
  }

  const proposalId = Number((await params).id);
  if (!proposalId)
    return NextResponse.json({ error: "ID đề xuất không hợp lệ" }, { status: 400 });

  const body = (await req.json().catch(() => ({}))) as { reason?: string };
  const reason = (body.reason ?? "").trim().slice(0, 500);

  const emp = {
    select: { id: true, name: true, brand: true, contactInfo: { select: { email: true } } },
  };
  const p = await prisma.proposal.findUnique({
    where: { id: proposalId },
    include: {
      proposer: emp,
      createdBy: emp,
      signers: { include: { signer: emp }, orderBy: { level: "asc" } },
      approvers: { include: { approver: emp }, orderBy: { level: "asc" } },
      // email đề xuất xe kèm thông tin chuyến xe
      vehicle: true,
      vehicleBookings: {
        include: { vehicle: true },
        orderBy: [{ startAt: "asc" }, { vehicleId: "asc" }],
      },
    },
  });
  if (!p) return NextResponse.json({ error: "Không tìm thấy đề xuất" }, { status: 404 });

  const [actor, scope] = await Promise.all([
    prisma.employee.findUnique({
      where: { id: user.id },
      select: { name: true, role: true, isActive: true },
    }),
    getVehicleCancelScope(user.id),
  ]);
  if (!actor?.isActive)
    return NextResponse.json({ error: "Tài khoản không còn hoạt động" }, { status: 403 });

  const isAdmin = actor.role === "ADMIN";
  const isOwner = p.proposerId === user.id || p.createdById === user.id;
  const byVehiclePermission = inVehicleCancelScope(scope, {
    proposalType: p.proposalType,
    proposerBrand: p.proposer.brand,
  });
  const isOpen = (OPEN as readonly string[]).includes(p.status);
  const wasApproved = p.status === "approved";

  if (p.status === "cancelled")
    return NextResponse.json({ error: "Đề xuất này đã được rút trước đó." }, { status: 400 });
  if (p.status === "rejected")
    return NextResponse.json({ error: "Đề xuất đã bị từ chối, không cần rút." }, { status: 400 });

  if (wasApproved) {
    if (!byVehiclePermission)
      return NextResponse.json(
        {
          error: isVehicleProposal(p.proposalType)
            ? "Đề xuất đã được duyệt xong — chỉ người được cấp quyền rút đề xuất xe mới rút được."
            : "Đề xuất đã được duyệt xong, không thể rút.",
        },
        { status: 403 },
      );
    if (p.paidAt)
      return NextResponse.json(
        { error: "Đề xuất đã được kế toán thanh toán, không thể rút." },
        { status: 400 },
      );
  } else if (!isOpen || !(isOwner || isAdmin || byVehiclePermission)) {
    return NextResponse.json(
      { error: "Chỉ người đề xuất, Admin hoặc người được cấp quyền rút đề xuất xe mới được rút" },
      { status: 403 },
    );
  }

  // Rút đề xuất đã duyệt, hoặc rút hộ bằng quyền rút đề xuất xe → bắt buộc lý do
  const needReason = wasApproved || !(isOwner || isAdmin);
  if (needReason && reason.length < 5)
    return NextResponse.json(
      { error: "Vui lòng nhập lý do rút đề xuất (ít nhất 5 ký tự)" },
      { status: 400 },
    );

  // Chỉ đổi khi trạng thái chưa đổi (tránh đè lên lúc người khác vừa duyệt / từ chối / thanh toán)
  const r = await prisma.proposal.updateMany({
    where: { id: p.id, status: p.status as ProposalStatus, paidAt: null },
    data: {
      status: "cancelled",
      cancelledAt: new Date(),
      cancelledById: user.id,
      cancelReason: reason || null,
    },
  });
  if (r.count === 0)
    return NextResponse.json(
      { error: "Trạng thái đề xuất vừa thay đổi, vui lòng tải lại trang" },
      { status: 409 },
    );

  // Người liên quan: người đã ký / duyệt + người đang tới lượt + người đề xuất / tạo hộ
  // (đề xuất đã duyệt → tất cả người ký / duyệt)
  const pendingSigners = p.signers.filter((s) => s.status === "pending");
  const minSignerLevel = Math.min(...pendingSigners.map((s) => s.level ?? 0));
  const pendingApprovers = p.approvers.filter((a) => a.status === "pending");
  const minApproverLevel = Math.min(...pendingApprovers.map((a) => a.level ?? 0));
  const people = [
    ...p.signers
      .filter(
        (s) =>
          s.status !== "pending" ||
          (p.status === "pending_signatures" && (s.level ?? 0) === minSignerLevel),
      )
      .map((s) => s.signer),
    ...p.approvers
      .filter(
        (a) =>
          a.status !== "pending" ||
          (p.status === "waiting_approval" && (a.level ?? 0) === minApproverLevel),
      )
      .map((a) => a.approver),
    ...(p.createdBy ? [p.createdBy] : []),
    p.proposer,
  ].filter((e) => e && e.id !== user.id);
  const to = [
    ...new Set(
      people
        .map((e) => e.contactInfo?.email?.trim().toLowerCase())
        .filter((e): e is string => !!e),
    ),
  ];

  if (to.length) {
    EmailService.sendProposalCancelled({
      to,
      proposal: p,
      actorName: actor.name ?? "Admin",
      reason: reason || null,
      wasApproved,
      onBehalf: !isOwner,
    }).catch((e) => console.error("[proposal-cancel] gửi thông báo lỗi:", e));
  }

  return NextResponse.json({ message: "Đã rút đề xuất", notified: to.length });
}
