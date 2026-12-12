export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import jwt from "jsonwebtoken";
import { prisma } from "@/lib/prisma";
import { sha256Of } from "@/lib/file-service";
import { formatCode, isAccountant, normalizeCode } from "@/lib/proposal-verify";
import { canViewProposal } from "@/lib/proposal-access";

const JWT_SECRET = process.env.JWT_SECRET || "your-secret-key";

function getUser(req: NextRequest) {
  try {
    const token = req.cookies.get("token-hrm")?.value;
    if (!token) return null;
    return jwt.verify(token, JWT_SECRET) as { id: number; role: string };
  } catch {
    return null;
  }
}

const empSel = {
  select: {
    id: true,
    name: true,
    employeeCode: true,
    workInfo: {
      select: {
        department: { select: { name: true } },
        position: { select: { name: true } },
      },
    },
  },
} as const;

const findByCode = (code: string) =>
  prisma.proposal.findUnique({
    where: { verifyCode: code },
    include: {
      proposer: empSel,
      paidBy: { select: { id: true, name: true, employeeCode: true } },
      signers: { include: { signer: empSel }, orderBy: { level: "asc" } },
      approvers: { include: { approver: empSel }, orderBy: { level: "asc" } },
      files: {
        select: {
          id: true,
          filename: true,
          mimeType: true,
          fileSize: true,
          sha256: true,
          data: true,
        },
      },
      vehicleBookings: {
        include: { vehicle: true },
        orderBy: [{ startAt: "asc" }, { vehicleId: "asc" }],
      },
      vehicle: true,
      printLogs: {
        include: { printedBy: { select: { name: true, employeeCode: true } } },
        orderBy: { printedAt: "desc" },
        take: 20,
      },
    },
  });

// ---------------------------------------------------------------------------
// GET /api/proposals/verify?code=XXXX-XXXX — tra cứu đề xuất từ mã trên bản in
// ---------------------------------------------------------------------------
export async function GET(req: NextRequest) {
  const user = getUser(req);
  if (!user)
    return NextResponse.json({ error: "Vui lòng đăng nhập" }, { status: 401 });

  const code = normalizeCode(req.nextUrl.searchParams.get("code") || "");
  if (code.length < 6)
    return NextResponse.json({ error: "Mã xác thực không hợp lệ" }, { status: 400 });

  const p = await findByCode(code);
  if (!p)
    return NextResponse.json(
      {
        error:
          "Không tìm thấy đề xuất với mã này. Bản in có thể bị làm giả hoặc gõ sai mã.",
      },
      { status: 404 },
    );

  const accountant = await isAccountant(user.id);

  // Người không liên quan quét QR: chỉ thấy bản in thật / giả, trạng thái duyệt và thanh toán.
  // Nội dung, file, người ký chỉ dành cho kế toán, Admin, người liên quan, người được xem tất cả.
  const fullAccess =
    accountant || user.role === "ADMIN" || (await canViewProposal(user.id, p.id));
  if (!fullAccess)
    return NextResponse.json({
      limited: true,
      code: formatCode(code),
      proposal: { id: p.id, status: p.status, proposalType: p.proposalType, createdAt: p.createdAt },
      payment: p.paidAt ? { paidAt: p.paidAt } : null,
      filesTampered: false,
      files: [],
      printCount: p.printCount,
      printLogs: [],
      canMarkPaid: false,
      isAccountant: false,
      canUndoPaid: false,
    });

  // So vân tay: nội dung file hiện tại có giống lúc tải lên không
  const files = p.files.map((f) => {
    const current = sha256Of(Buffer.from(f.data));
    return {
      id: f.id,
      filename: f.filename,
      mimeType: f.mimeType,
      fileSize: f.fileSize,
      sha256: f.sha256,
      // null = file cũ chưa có vân tay (tải lên trước khi có tính năng này)
      intact: f.sha256 ? f.sha256 === current : null,
    };
  });

  return NextResponse.json({
    code: formatCode(code),
    proposal: {
      id: p.id,
      title: p.title,
      description: p.description,
      proposalType: p.proposalType,
      status: p.status,
      createdAt: p.createdAt,
      proposer: p.proposer,
      vehicleAmount: p.vehicleAmount,
      vehicleKm: p.vehicleKm,
      roAmount: p.roAmount,
      roNumber: p.roNumber,
      customerName: p.customerName,
      pickupPlace: p.pickupPlace,
      dropoffPlace: p.dropoffPlace,
      vehicleBookings: p.vehicleBookings,
      vehicle: p.vehicle,
      startAt: p.startAt,
      endAt: p.endAt,
      signers: p.signers.map((s) => ({
        name: s.signer.name,
        employeeCode: s.signer.employeeCode,
        position: s.signer.workInfo?.position?.name ?? null,
        status: s.status,
        at: s.signedAt,
        reason: s.reason,
      })),
      approvers: p.approvers.map((a) => ({
        name: a.approver.name,
        employeeCode: a.approver.employeeCode,
        position: a.approver.workInfo?.position?.name ?? null,
        status: a.status,
        at: a.approvedAt,
        reason: a.reason,
      })),
    },
    files,
    filesTampered: files.some((f) => f.intact === false),
    payment: p.paidAt
      ? { paidAt: p.paidAt, paidBy: p.paidBy, note: p.paidNote }
      : null,
    // Dấu vết lần hủy thanh toán gần nhất (nếu có)
    paymentHistory: !p.paidAt && p.paidNote ? p.paidNote : null,
    printCount: p.printCount,
    lastPrintedAt: p.lastPrintedAt,
    printLogs: p.printLogs.map((l) => ({
      at: l.printedAt,
      by: l.printedBy.name,
      employeeCode: l.printedBy.employeeCode,
    })),
    canMarkPaid:
      accountant &&
      p.status === "approved" &&
      !p.paidAt &&
      !files.some((f) => f.intact === false),
    isAccountant: accountant,
    canUndoPaid: user.role === "ADMIN" && !!p.paidAt,
  });
}

// ---------------------------------------------------------------------------
// POST /api/proposals/verify  { code, note? } — kế toán đánh dấu đã thanh toán
// ---------------------------------------------------------------------------
export async function POST(req: NextRequest) {
  const user = getUser(req);
  if (!user)
    return NextResponse.json({ error: "Vui lòng đăng nhập" }, { status: 401 });
  if (!(await isAccountant(user.id)))
    return NextResponse.json(
      { error: "Chỉ kế toán mới được đánh dấu đã thanh toán" },
      { status: 403 },
    );

  const body = (await req.json().catch(() => ({}))) as {
    code?: string;
    note?: string;
  };
  const code = normalizeCode(body.code || "");
  const p = await prisma.proposal.findUnique({
    where: { verifyCode: code },
    select: { id: true, status: true, paidAt: true },
  });
  if (!p)
    return NextResponse.json({ error: "Không tìm thấy đề xuất" }, { status: 404 });
  if (p.status !== "approved")
    return NextResponse.json(
      { error: "Đề xuất chưa được duyệt xong, không được thanh toán" },
      { status: 400 },
    );

  // File bị sửa sau khi tải lên → không cho thanh toán
  const files = await prisma.file.findMany({
    where: { proposalId: p.id },
    select: { sha256: true, data: true },
  });
  if (files.some((f) => f.sha256 && f.sha256 !== sha256Of(Buffer.from(f.data))))
    return NextResponse.json(
      {
        error:
          "File của đề xuất đã bị thay đổi sau khi tải lên. Không được thanh toán, báo quản lý / IT.",
      },
      { status: 409 },
    );

  // Chỉ ghi khi chưa thanh toán → 2 người bấm cùng lúc cũng chỉ 1 người thành công
  const r = await prisma.proposal.updateMany({
    where: { id: p.id, paidAt: null, status: "approved" },
    data: {
      paidAt: new Date(),
      paidById: user.id,
      paidNote: body.note?.trim().slice(0, 255) || null,
    },
  });
  if (r.count === 0)
    return NextResponse.json(
      { error: "Đề xuất này ĐÃ ĐƯỢC THANH TOÁN trước đó" },
      { status: 409 },
    );

  return NextResponse.json({ message: "Đã đánh dấu thanh toán" });
}

// ---------------------------------------------------------------------------
// DELETE /api/proposals/verify  { code, reason } — Admin hủy đánh dấu (bấm nhầm)
// ---------------------------------------------------------------------------
export async function DELETE(req: NextRequest) {
  const user = getUser(req);
  if (!user)
    return NextResponse.json({ error: "Vui lòng đăng nhập" }, { status: 401 });
  if (user.role !== "ADMIN")
    return NextResponse.json(
      { error: "Chỉ Admin mới được hủy đánh dấu thanh toán" },
      { status: 403 },
    );

  const body = (await req.json().catch(() => ({}))) as {
    code?: string;
    reason?: string;
  };
  const reason = body.reason?.trim();
  if (!reason)
    return NextResponse.json({ error: "Phải nhập lý do hủy" }, { status: 400 });

  const code = normalizeCode(body.code || "");
  const p = await prisma.proposal.findUnique({
    where: { verifyCode: code },
    select: { id: true, paidAt: true, paidById: true },
  });
  if (!p?.paidAt)
    return NextResponse.json({ error: "Đề xuất chưa thanh toán" }, { status: 400 });

  const admin = await prisma.employee.findUnique({
    where: { id: user.id },
    select: { name: true },
  });
  const when = new Date().toLocaleString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
  });
  // Giữ dấu vết: ghi chú lại việc hủy (trang xác thực sẽ hiện dòng này)
  await prisma.proposal.update({
    where: { id: p.id },
    data: {
      paidAt: null,
      paidById: null,
      paidNote: `Đã HỦY thanh toán lúc ${when} bởi ${admin?.name ?? `Admin #${user.id}`}. Lý do: ${reason}`.slice(0, 255),
    },
  });
  console.warn(
    `[verify] Admin ${user.id} hủy thanh toán đề xuất ${p.id} (đã trả lúc ${p.paidAt.toISOString()} bởi ${p.paidById}). Lý do: ${reason}`,
  );
  return NextResponse.json({ message: "Đã hủy đánh dấu thanh toán" });
}
