// Chạy 1 lần khi server Next.js khởi động
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  // Lịch cảnh báo "không có chấm công vào" chỉ chạy ở bản production (next start),
  // trừ khi ép bằng ATTENDANCE_ALERT_SCHEDULER=on; tắt hẳn bằng ATTENDANCE_ALERT_SCHEDULER=off
  const flag = process.env.ATTENDANCE_ALERT_SCHEDULER;
  if (flag === "off") return;
  if (process.env.NODE_ENV !== "production" && flag !== "on") return;
  const { startAttendanceAlertScheduler } = await import("@/lib/attendance-alert-scheduler");
  startAttendanceAlertScheduler();
}
