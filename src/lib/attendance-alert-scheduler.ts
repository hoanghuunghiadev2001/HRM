// Lịch chạy trong tiến trình Next.js (server tự host): mỗi phút kiểm tra,
// thứ 2 – thứ 7 từ 08:30 đến 11:00 giờ VN thì chạy cảnh báo "không có chấm công vào" 1 lần / ngày.
// Nhiều tiến trình / khởi động lại: claimDailyRun() bảo đảm chỉ 1 lần chạy mỗi ngày,
// AttendanceAlertLog bảo đảm mỗi nhân viên chỉ nhận 1 email / ngày.
import {
  CHECK_TIME,
  claimDailyRun,
  isAlertEnabled,
  runAttendanceAlert,
  vnNow,
} from "@/lib/attendance-alert";

const LAST_START = "11:00"; // quá giờ này mà chưa chạy (server tắt) thì bỏ qua ngày đó
const TICK_MS = 60_000;

let started = false;
let running = false;
let doneKey = "";

async function tick() {
  if (running) return;
  const now = vnNow();
  const key = now.format("YYYY-MM-DD");
  const hm = now.format("HH:mm");
  if (doneKey === key || now.day() === 0 || hm < CHECK_TIME || hm >= LAST_START) return;
  running = true;
  try {
    // Đang tắt: không giành lượt, để Admin bật lại trong khung giờ vẫn chạy được
    if (!(await isAlertEnabled())) return;
    const claimed = await claimDailyRun(key);
    doneKey = key;
    if (!claimed) return; // tiến trình khác đã chạy
    // Kết quả (kể cả lý do bỏ qua) được ghi log + lưu cho trang Admin trong runAttendanceAlert
    await runAttendanceAlert({ date: key });
  } catch (err) {
    console.error("[attendance-alert] lỗi lịch chạy:", err);
  } finally {
    running = false;
  }
}

export function startAttendanceAlertScheduler() {
  if (started) return;
  started = true;
  setInterval(() => void tick(), TICK_MS).unref?.();
  console.log(`[attendance-alert] đã bật lịch chạy ${CHECK_TIME} thứ 2 – thứ 7 (giờ VN)`);
}
