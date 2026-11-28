-- Nghỉ phép theo từng ngày + số phép năm (chạy 1 lần trên MySQL, hoặc dùng `npx prisma db push`)
CREATE TABLE `LeaveRequestDay` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `leaveRequestId` INT NOT NULL,
  `date` DATE NOT NULL,
  `session` ENUM('FULL','AM','PM') NOT NULL DEFAULT 'FULL',
  `leaveType` ENUM('PN','NB','PC','PT','Cgt','PB','TS','PR') NOT NULL,
  `hours` DOUBLE NOT NULL,
  INDEX `LeaveRequestDay_leaveRequestId_idx`(`leaveRequestId`),
  INDEX `LeaveRequestDay_date_idx`(`date`),
  PRIMARY KEY (`id`),
  CONSTRAINT `LeaveRequestDay_leaveRequestId_fkey` FOREIGN KEY (`leaveRequestId`) REFERENCES `LeaveRequest`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `LeaveBalance` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `employeeId` INT NOT NULL,
  `year` INT NOT NULL,
  `annualDays` DOUBLE NOT NULL DEFAULT 0,
  `note` VARCHAR(191) NULL,
  `updatedBy` INT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  UNIQUE INDEX `LeaveBalance_employeeId_year_key`(`employeeId`, `year`),
  INDEX `LeaveBalance_year_idx`(`year`),
  PRIMARY KEY (`id`),
  CONSTRAINT `LeaveBalance_employeeId_fkey` FOREIGN KEY (`employeeId`) REFERENCES `Employee`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
