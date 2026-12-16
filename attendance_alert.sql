-- Cảnh báo "không có chấm công vào": mỗi ngày làm việc (thứ 2 – thứ 7, trừ ngày lễ) lúc 08:30
-- hệ thống gửi email cho nhân viên chưa có giờ vào và không có đơn nghỉ đã duyệt phủ giờ vào ca,
-- CC quản lý trực tiếp. Admin bật/tắt, khai báo ngày lễ và danh sách miễn tại Quản trị → Cảnh báo chấm công.

-- Ngày nghỉ lễ (ngày VN)
CREATE TABLE `Holiday` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `date` DATE NOT NULL,
  `name` VARCHAR(200) NOT NULL,
  `createdById` INT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `Holiday_date_key`(`date`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Nhân viên được miễn cảnh báo
CREATE TABLE `AttendanceAlertExempt` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `employeeId` INT NOT NULL,
  `note` VARCHAR(255) NULL,
  `grantedById` INT NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `AttendanceAlertExempt_employeeId_key`(`employeeId`),
  INDEX `AttendanceAlertExempt_grantedById_idx`(`grantedById`),
  PRIMARY KEY (`id`),
  CONSTRAINT `AttendanceAlertExempt_employeeId_fkey` FOREIGN KEY (`employeeId`) REFERENCES `Employee`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `AttendanceAlertExempt_grantedById_fkey` FOREIGN KEY (`grantedById`) REFERENCES `Employee`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Nhật ký đã gửi (chống gửi trùng: 1 nhân viên / 1 ngày)
CREATE TABLE `AttendanceAlertLog` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `employeeId` INT NOT NULL,
  `date` DATE NOT NULL,
  `status` VARCHAR(20) NOT NULL,
  `toEmails` TEXT NULL,
  `ccEmails` TEXT NULL,
  `error` TEXT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  UNIQUE INDEX `AttendanceAlertLog_employeeId_date_key`(`employeeId`, `date`),
  INDEX `AttendanceAlertLog_date_idx`(`date`),
  PRIMARY KEY (`id`),
  CONSTRAINT `AttendanceAlertLog_employeeId_fkey` FOREIGN KEY (`employeeId`) REFERENCES `Employee`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Cài đặt khóa / giá trị (attendanceAlert.enabled, attendanceAlert.lastRun)
CREATE TABLE `AppSetting` (
  `key` VARCHAR(100) NOT NULL,
  `value` TEXT NOT NULL,
  `updatedById` INT NULL,
  `updatedAt` DATETIME(3) NOT NULL,
  PRIMARY KEY (`key`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
