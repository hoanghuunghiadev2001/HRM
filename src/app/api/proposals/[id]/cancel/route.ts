// Rút đề xuất khi chưa duyệt xong + thông báo cho người liên quan
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import jwt from "jsonwebtoken";
import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/mail";

const JWT_SECRET = process.env.JWT_SECRET || "your-secret-key";
const OPEN = ["pending_signatures", "waiting_approval"] as const;

const esc = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

const TYPE_LABEL: Record<string, string> = {
  REGULAR: "Đề xuất",
  VEHICLE: "Đề xuất xe nội bộ",
  VEHICLE_GRAB: "Đề xuất xe Grab",
};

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

  const emp = { select: { id: true, name: true, contactInfo: { select: { email: true } } } };
  const p = await prisma.proposal.findUnique({
    where: { id: proposalId },
    include: {
      proposer: emp,
      createdBy: emp,
      signers: { include: { signer: emp }, orderBy: { level: "asc" } },
      approvers: { include: { approver: emp }, orderBy: { level: "asc" } },
    },
  });
  if (!p) return NextResponse.json({ error: "Không tìm thấy đề xuất" }, { status: 404 });

  const isAdmin = user.role === "ADMIN";
  const isOwner = p.proposerId === user.id || p.createdById === user.id;
  if (!isOwner && !isAdmin)
    return NextResponse.json(
      { error: "Chỉ người đề xuất hoặc Admin mới được rút đề xuất" },
      { status: 403 },
    );

  if (!(OPEN as readonly string[]).includes(p.status))
    return NextResponse.json(
      {
        error:
          p.status === "approved"
            ? "Đề xuất đã được duyệt xong, không thể rút."
            : p.status === "cancelled"
              ? "Đề xuất này đã được rút trước đó."
              : "Đề xuất đã bị từ chối, không cần rút.",
      },
      { status: 400 },
    );

  // Chỉ đổi khi vẫn đang chờ (tránh đè lên lúc người duyệt vừa bấm duyệt xong)
  const r = await prisma.proposal.updateMany({
    where: { id: p.id, status: { in: [...OPEN] } },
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

  // Người liên quan: người đã ký / duyệt + người đang tới lượt (+ người đề xuất nếu Admin rút hộ)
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
    ...(p.createdById !== user.id ? [p.createdBy] : []),
    ...(p.proposerId !== user.id ? [p.proposer] : []),
  ].filter((e) => e.id !== user.id);
  const to = [...new Set(people.map((e) => e.contactInfo?.email).filter((e): e is string => !!e))];

  const actor =
    (
      await prisma.employee.findUnique({
        where: { id: user.id },
        select: { name: true },
      })
    )?.name ?? "Admin";
  const kind = TYPE_LABEL[p.proposalType] ?? "Đề xuất";
  const title = p.title || p.name || `#${p.id}`;

  if (to.length) {
    sendEmail({
      to,
      subject: `${kind} "${title}" đã được rút`,
      push: {
        title: `${actor} đã rút ${kind.toLowerCase()}`,
        body: `"${title}"${reason ? ` · Lý do: ${reason}` : ""}. Không cần ký / duyệt nữa.`,
        link: `/dashboard/proposal/my-proposals/${p.id}`,
      },
      html: `
<div style="font-family:Arial,sans-serif;line-height:1.6;color:#333;max-width:600px">
  <h2 style="color:#dc2626">${esc(kind)} đã được rút</h2>
  <p><b>${esc(actor)}</b> đã rút ${esc(kind.toLowerCase())} <b>"${esc(title)}"</b>${isOwner ? "" : ` của <b>${esc(p.proposer.name)}</b>`}.</p>
  ${reason ? `<p><b>Lý do:</b> ${esc(reason)}</p>` : ""}
  <p>Anh/Chị <b>không cần ký / duyệt</b> đề xuất này nữa. Các link duyệt trong email trước đó không còn tác dụng.</p>
  <p><a href="${process.env.detailUrlRequest || ""}/proposal/my-proposals/${p.id}" style="background:#ff511a;color:#fff;padding:10px 22px;border-radius:6px;text-decoration:none;font-weight:bold">Xem đề xuất</a></p>
  <p style="color:#94a3b8;font-size:12px">Email tự động từ hệ thống HRM, vui lòng không trả lời.</p>
</div>`,
    }).catch((e) => console.error("[proposal-cancel] gửi thông báo lỗi:", e));
  }

  return NextResponse.json({ message: "Đã rút đề xuất", notified: to.length });
}
