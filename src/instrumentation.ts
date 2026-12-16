// Chạy 1 lần khi server Next.js khởi động.
// Lưu ý: file này được biên dịch cho cả Node lẫn Edge. Mọi import module Node
// (mail, web-push, prisma...) PHẢI nằm trong khối `if (process.env.NEXT_RUNTIME === "nodejs")`
// để webpack loại bỏ khỏi bản Edge (không dùng `return` sớm).
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    // Lịch cảnh báo "không có chấm công vào" chỉ chạy ở bản production (next start),
    // trừ khi ép bằng ATTENDANCE_ALERT_SCHEDULER=on; tắt hẳn bằng ATTENDANCE_ALERT_SCHEDULER=off
    const flag = process.env.ATTENDANCE_ALERT_SCHEDULER;
    if (flag !== "off" && (process.env.NODE_ENV === "production" || flag === "on")) {
      const { startAttendanceAlertScheduler } = await import("./lib/attendance-alert-scheduler");
      startAttendanceAlertScheduler();
    }
  }
}
