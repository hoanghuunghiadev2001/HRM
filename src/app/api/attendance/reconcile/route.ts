// Đối soát dữ liệu máy chấm công với HRM (chỉ đọc, không ghi gì).
// Gọi từ zk-service (server nội bộ) với "Authorization: Bearer <JWT_SECRET>".
// POST { from: "YYYY-MM-DD", to: "YYYY-MM-DD", logs: [{ deviceUserId, recordTime, machineIp }] }
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { isMachineRequest } from "@/lib/machine-secret";
import { AttendanceLogicService } from "@/services/attendance-logic.service";

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export async function POST(req: Request) {
  if (!isMachineRequest(req))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = (await req.json().catch(() => null)) as {
    from?: string;
    to?: string;
    logs?: unknown;
  } | null;
  const { from, to } = body ?? {};
  if (!from || !to || !DAY.test(from) || !DAY.test(to) || from > to)
    return NextResponse.json({ error: "Khoảng ngày không hợp lệ" }, { status: 400 });
  const days = (Date.parse(to) - Date.parse(from)) / 86400000 + 1;
  if (days > 62)
    return NextResponse.json({ error: "Tối đa 62 ngày mỗi lần đối soát" }, { status: 400 });
  if (!Array.isArray(body?.logs))
    return NextResponse.json({ error: "Thiếu logs" }, { status: 400 });

  try {
    const result = await AttendanceLogicService.reconcile(body.logs, from, to);
    return NextResponse.json(result);
  } catch (e: unknown) {
    console.error("Reconcile API Error:", e);
    return NextResponse.json({ error: "Lỗi đối soát" }, { status: 500 });
  }
}
