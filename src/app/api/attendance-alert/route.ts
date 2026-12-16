// Admin global: cài đặt + xem trước cảnh báo "không có chấm công vào"
//   GET ?date=YYYY-MM-DD  → trạng thái bật/tắt, danh sách sẽ gửi (dry-run) + nhật ký đã gửi ngày đó
//   PUT { enabled }       → bật / tắt gửi tự động
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireGlobalAdmin } from "@/lib/api-auth";
import {
  CHECK_TIME,
  dbDate,
  getLastResult,
  getLastRun,
  parseDateKey,
  runAttendanceAlert,
  setAlertEnabled,
  SHIFT_START,
  vnTodayKey,
} from "@/lib/attendance-alert";

export async function GET(req: NextRequest) {
  const user = await requireGlobalAdmin(req);
  if (user instanceof Response) return user;
  const raw = req.nextUrl.searchParams.get("date");
  const date = raw ? parseDateKey(raw) : vnTodayKey();
  if (!date) return NextResponse.json({ error: "Ngày không hợp lệ" }, { status: 400 });

  const [preview, lastRun, lastResult, logs] = await Promise.all([
    runAttendanceAlert({ date, dryRun: true }),
    getLastRun(),
    getLastResult(),
    prisma.attendanceAlertLog.findMany({
      where: { date: dbDate(date) },
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        status: true,
        toEmails: true,
        ccEmails: true,
        error: true,
        updatedAt: true,
        employee: {
          select: {
            name: true,
            employeeCode: true,
            workInfo: { select: { department: { select: { name: true } } } },
          },
        },
      },
    }),
  ]);

  return NextResponse.json({
    enabled: preview.enabled,
    lastRun,
    lastResult,
    checkTime: CHECK_TIME,
    shiftStart: SHIFT_START,
    preview,
    logs: logs.map((l) => ({
      id: l.id,
      status: l.status,
      toEmails: l.toEmails,
      ccEmails: l.ccEmails,
      error: l.error,
      updatedAt: l.updatedAt,
      name: l.employee.name,
      employeeCode: l.employee.employeeCode,
      department: l.employee.workInfo?.department?.name ?? null,
    })),
  });
}

export async function PUT(req: Request) {
  const user = await requireGlobalAdmin(req);
  if (user instanceof Response) return user;
  const body = (await req.json().catch(() => ({}))) as { enabled?: unknown };
  if (typeof body.enabled !== "boolean")
    return NextResponse.json({ error: "Dữ liệu không hợp lệ" }, { status: 400 });
  await setAlertEnabled(body.enabled, user.id);
  return NextResponse.json({
    message: body.enabled
      ? `Đã BẬT gửi email tự động lúc ${CHECK_TIME} (thứ 2 – thứ 7)`
      : "Đã TẮT gửi email tự động",
  });
}
