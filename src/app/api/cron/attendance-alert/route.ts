// Gọi từ bên ngoài (zk-service, Task Scheduler...) để chạy cảnh báo "không có chấm công vào".
// Xác thực: header "Authorization: Bearer <JWT_SECRET>" (cùng khóa zk-service) hoặc Bearer <CRON_SECRET>.
//   GET/POST /api/cron/attendance-alert?dryRun=1            → chỉ trả danh sách sẽ gửi, không gửi
//   GET/POST /api/cron/attendance-alert                     → gửi cho hôm nay (nếu đã bật, sau 08:30)
//   ?date=YYYY-MM-DD   ngày xét (mặc định hôm nay giờ VN)
//   ?force=1           bỏ qua công tắc tắt + bộ lọc an toàn + giới hạn ngày cũ
//   ?testTo=a@b.com&limit=3   gửi thử về 1 hộp thư, không ghi nhật ký
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

import { timingSafeEqual } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { isMachineRequest } from "@/lib/machine-secret";
import { parseDateKey, runAttendanceAlert } from "@/lib/attendance-alert";

function isCronRequest(req: Request) {
  if (isMachineRequest(req)) return true;
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = Buffer.from(req.headers.get("authorization") || "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

async function handle(req: NextRequest) {
  if (!isCronRequest(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const q = req.nextUrl.searchParams;
  const rawDate = q.get("date");
  const date = rawDate ? parseDateKey(rawDate) : undefined;
  if (date === null)
    return NextResponse.json({ error: "date phải dạng YYYY-MM-DD" }, { status: 400 });
  const testTo = q.get("testTo")?.trim() || undefined;
  if (testTo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(testTo))
    return NextResponse.json({ error: "testTo không phải email" }, { status: 400 });
  const yes = (k: string) => ["1", "true"].includes(q.get(k) ?? "");
  try {
    const r = await runAttendanceAlert({
      date,
      dryRun: yes("dryRun"),
      force: yes("force"),
      testTo,
      limit: Number(q.get("limit")) || undefined,
    });
    return NextResponse.json(r);
  } catch (err) {
    console.error("[attendance-alert] cron error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi máy chủ" },
      { status: 500 },
    );
  }
}

export const GET = handle;
export const POST = handle;
