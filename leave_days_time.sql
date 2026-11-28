-- Thêm giờ bắt đầu / kết thúc cho từng ngày nghỉ
ALTER TABLE `LeaveRequestDay`
  ADD COLUMN `startTime` VARCHAR(5) NULL AFTER `session`,
  ADD COLUMN `endTime` VARCHAR(5) NULL AFTER `startTime`;
