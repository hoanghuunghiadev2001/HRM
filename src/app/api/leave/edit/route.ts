// Cập nhật đơn phép (vd: xin 1 ngày nhưng thực tế nghỉ nửa ngày)
// Người được sửa: ADMIN, hoặc nhân viên được Admin cấp quyền (theo chi nhánh / tất cả)
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthUser } from "@/lib/auth-server";
import { sendEmail } from "@/lib/mail";
import { LeaveStatus } from "../../../../../generated/prisma";
import { dbDateKey, toDbDate } from "@/lib/leave-balance";
import { hoursToDays } from "@/lib/leave-shared";
import {
  describeLeaveDays,
  findLeaveOverlap,
  normalizeLeaveDays,
} from "@/lib/leave-days-server";
import {
  getLeaveEditScope,
  inEditScope,
  scopeEmployeeWhere,
} from "@/lib/leave-editor";

const esc = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

type DayLike = {
  date: Date;
  session: string;
  startTime: string | null;
  endTime: string | null;
  leaveType: string;
  hours: number;
};

function summarize(
  days: DayLike[],
  legacy: { startDate: Date; endDate: Date; leaveType: string; totalHours: number | null },
) {
  if (!days.length) {
    const f = (d: Date) =>
      d.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour12: false });
    return [
      `${f(legacy.startDate)} → ${f(legacy.endDate)} · ${legacy.leaveType} · ${legacy.totalHours ?? 0} giờ`,
    ];
  }
  return describeLeaveDays(
    days.map((d) => ({ ...d, date: dbDateKey(d.date) })),
  );
}

// ---------------------------------------------------------------------------
// GET /api/leave/edit?me=1 — phạm vi được sửa của mình (để hiện nút / menu)
// GET /api/leave/edit?id=… — nhật ký sửa của 1 đơn
// ---------------------------------------------------------------------------
export async function GET(req: Request) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  const url = new URL(req.url);

  if (url.searchParams.get("me")) {
    const scope = await getLeaveEditScope(user.id, user.role);
    return NextResponse.json({ canEdit: !!scope, brand: scope?.brand ?? null });
  }

  const id = Number(url.searchParams.get("id"));
  if (!id) return NextResponse.json({ error: "Thiếu id" }, { status: 400 });
  const logs = await prisma.leaveEditLog
    .findMany({
      where: { leaveRequestId: id },
      include: { editedBy: { select: { name: true, employeeCode: true } } },
      orderBy: { editedAt: "desc" },
    })
    .catch(() => []);
  return NextResponse.json({
    logs: logs.map((l) => ({
      id: l.id,
      at: l.editedAt,
      by: l.editedBy.name,
      employeeCode: l.editedBy.employeeCode,
      note: l.note,
      before: l.before.split("\n"),
      after: l.after.split("\n"),
    })),
  });
}

// ---------------------------------------------------------------------------
// PUT /api/leave/edit  { id, days: [{date, startTime, endTime, leaveType}], note }
// ---------------------------------------------------------------------------
export async function PUT(req: Request) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  const scope = await getLeaveEditScope(user.id, user.role);
  if (!scope)
    return NextResponse.json(
      { error: "Bạn không có quyền cập nhật đơn phép" },
      { status: 403 },
    );

  const body = (await req.json().catch(() => ({}))) as {
    id?: number;
    days?: unknown;
    note?: string;
  };
  const id = Number(body.id);
  const note = (body.note ?? "").trim();
  if (!id) return NextResponse.json({ error: "Thiếu ID đơn" }, { status: 400 });
  if (!note)
    return NextResponse.json(
      { error: "Vui lòng nhập lý do cập nhật" },
      { status: 400 },
    );

  const leave = await prisma.leaveRequest.findFirst({
    where: { id, employee: scopeEmployeeWhere(scope) },
    include: {
      days: { orderBy: [{ date: "asc" }, { startTime: "asc" }] },
      employee: {
        select: { id: true, name: true, employeeCode: true, brand: true, contactInfo: true },
      },
      approvalSteps: {
        include: {
          approvers: { include: { approver: { select: { contactInfo: true } } } },
        },
      },
    },
  });
  if (!leave || !inEditScope(scope, leave.employee.brand))
    return NextResponse.json(
      { error: "Không tìm thấy đơn, hoặc đơn không thuộc chi nhánh bạn được sửa" },
      { status: 404 },
    );
  if (leave.status !== LeaveStatus.pending && leave.status !== LeaveStatus.approved)
    return NextResponse.json(
      { error: "Chỉ sửa được đơn đang chờ hoặc đã duyệt" },
      { status: 400 },
    );

  const norm = normalizeLeaveDays(body.days);
  if ("error" in norm) return NextResponse.json({ error: norm.error }, { status: 400 });

  const overlap = await findLeaveOverlap(leave.employeeId, norm, leave.id);
  if (overlap) return NextResponse.json({ error: overlap }, { status: 400 });

  const before = summarize(leave.days, leave);
  const after = describeLeaveDays(norm.dayRows);
  const beforeText = `${before.join("\n")}\nTổng: ${hoursToDays(leave.totalHours ?? 0)} ngày (${leave.totalHours ?? 0} giờ)`;
  const afterText = `${after.join("\n")}\nTổng: ${hoursToDays(norm.totalHours)} ngày (${norm.totalHours} giờ)`;
  if (beforeText === afterText)
    return NextResponse.json({ error: "Không có thay đổi nào" }, { status: 400 });

  await prisma.$transaction([
    prisma.leaveRequestDay.deleteMany({ where: { leaveRequestId: leave.id } }),
    prisma.leaveRequest.update({
      where: { id: leave.id },
      data: {
        startDate: norm.start,
        endDate: norm.end,
        totalHours: norm.totalHours,
        leaveType: norm.leaveType as never,
        days: {
          create: norm.dayRows.map((d) => ({
            date: toDbDate(d.date),
            session: d.session,
            startTime: d.startTime,
            endTime: d.endTime,
            leaveType: d.leaveType as never,
            hours: d.hours,
          })),
        },
      },
    }),
    prisma.leaveEditLog.create({
      data: {
        leaveRequestId: leave.id,
        editedById: user.id,
        note: note.slice(0, 500),
        before: beforeText,
        after: afterText,
      },
    }),
  ]);

  // Thông báo cho người xin phép + người duyệt (mail + chuông + thông báo nổi)
  const editor = await prisma.employee.findUnique({
    where: { id: user.id },
    select: { name: true },
  });
  const to = [
    leave.employee.contactInfo?.email,
    ...leave.approvalSteps.flatMap((s) =>
      s.approvers.map((a) => a.approver?.contactInfo?.email),
    ),
  ].filter((e): e is string => !!e);
  if (to.length) {
    const li = (rows: string[]) => rows.map((r) => `<li>${esc(r)}</li>`).join("");
    sendEmail({
      to: [...new Set(to)],
      subject: `Đơn nghỉ phép của ${leave.employee.name} đã được cập nhật`,
      push: {
        title: `Đơn nghỉ phép của ${leave.employee.name} đã được cập nhật`,
        body: `${editor?.name ?? "Quản trị"} sửa: ${after.join("; ")}. Lý do: ${note}`,
        link: "/dashboard/request",
      },
      html: `
<div style="font-family:Arial,sans-serif;line-height:1.6;color:#333;max-width:600px">
  <h2 style="color:#2563eb">Đơn nghỉ phép đã được cập nhật</h2>
  <p>Đơn nghỉ phép của <b>${esc(leave.employee.name)}</b> (${esc(leave.employee.employeeCode)}) vừa được <b>${esc(editor?.name ?? "Quản trị")}</b> cập nhật.</p>
  <p><b>Lý do cập nhật:</b> ${esc(note)}</p>
  <p style="margin-bottom:4px"><b>Trước:</b></p><ul style="margin-top:0;color:#64748b">${li(beforeText.split("\n"))}</ul>
  <p style="margin-bottom:4px"><b>Sau:</b></p><ul style="margin-top:0">${li(afterText.split("\n"))}</ul>
  <p><a href="${process.env.detailUrlRequest || ""}/request" style="background:#2563eb;color:#fff;padding:10px 22px;border-radius:6px;text-decoration:none;font-weight:bold">Xem đơn</a></p>
  <p style="color:#94a3b8;font-size:12px">Email tự động từ hệ thống HRM, vui lòng không trả lời.</p>
</div>`,
    }).catch((e) => console.error("[leave-edit] gửi thông báo lỗi:", e));
  }

  return NextResponse.json({ message: "Đã cập nhật đơn nghỉ phép" });
}
