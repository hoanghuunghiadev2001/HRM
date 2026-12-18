# Danh sách đi trễ / không chấm công — thiết kế ngắn

## Mục đích
Quản lý / nhân sự từng chi nhánh tự xem ai đi trễ, ai không chấm công vào, theo từng ngày
trong một khoảng ngày — không phải nhờ Admin xuất báo cáo. Người được cấp quyền chi nhánh nào
chỉ thấy nhân viên chi nhánh đó.

## Phạm vi
- Trang mới `/dashboard/late-attendance` (menu "Trễ / Không chấm công", cạnh "Chấm công").
- Bộ lọc: khoảng ngày (mặc định hôm nay, tối đa 62 ngày), chi nhánh (khóa nếu chỉ được 1 chi nhánh),
  phòng ban, loại (Đi trễ / Không chấm công / Cả hai), tìm tên/MSNV. Ô thống kê + bảng + Xuất Excel.
- Mỗi dòng = 1 nhân viên × 1 ngày: ngày, MSNV, tên, chi nhánh, phòng ban, giờ vào, giờ ra, số phút trễ, loại.

## Quy tắc
- Chỉ ngày làm việc: thứ 2 – thứ 7, trừ ngày lễ (bảng Holiday), như cảnh báo chấm công.
- Nhân viên đang làm (isActive), đã nhận việc (joinedTBD ≤ ngày), không thuộc danh sách miễn
  cảnh báo (AttendanceAlertExempt).
- **Không chấm công**: không có giờ vào ngày đó, và không có đơn nghỉ ĐÃ DUYỆT phủ giờ vào ca
  (cùng logic `src/lib/attendance-alert.ts`).
- **Đi trễ**: giờ vào sau 08:00 (tính theo phút), trừ khi có đơn nghỉ đã duyệt phủ từ 08:00 tới giờ vào.
- Máy chấm công lấy lần quẹt sớm nhất làm giờ vào, nên quẹt 1 lần thì lần đó luôn là "giờ vào". Mốc 12:00:
  - Lần quẹt đầu tiên từ 12:00 trở đi (1 hay 2 lần quẹt) → **Quên chấm vào**, không tính trễ;
    bỏ qua nếu có đơn nghỉ đã duyệt phủ buổi sáng.
  - Chỉ 1 lần quẹt trước 12:00 → **Quên chấm ra** (+ Đi trễ nếu sau 08:00); bỏ qua nếu có đơn nghỉ
    đã duyệt phủ 13:00–17:00.
- 1 người / 1 ngày có thể mang nhiều loại (vd Đi trễ + Quên chấm ra).
- Ngày hôm nay: "không chấm công" chỉ tính sau 08:30, "quên chấm ra" chỉ tính sau 17:00; ngày tương lai bỏ qua.

## Quyền xem
- Admin global: tất cả chi nhánh.
- Admin thường (không global): không tự có quyền, phải được cấp như mọi người (theo yêu cầu người dùng).
- Người được Admin global cấp (bảng mới `AttendanceViewer`: employeeId, brand NULL = tất cả):
  theo phạm vi được cấp. Trang phân quyền dùng lại `ScopedPermissionPage`, nằm trong nhóm Phân quyền.
- Server luôn tự khóa chi nhánh; không tin tham số chi nhánh từ trình duyệt.

## Cách làm (đã chọn)
Làm theo mẫu "Thống kê lái thử" (TestDriveViewer + ScopedPermissionPage + trang báo cáo antd).
Phương án khác đã loại: dùng lại "Quyền xem phép & chấm công" (LeaveViewPermission) — quyền đó theo
phòng ban / từng người, không theo chi nhánh; thêm cột vào bảng lương/khác — không liên quan.

## SQL
File `attendance_viewer.sql` tạo bảng `AttendanceViewer` (chạy tay như các lần trước).
