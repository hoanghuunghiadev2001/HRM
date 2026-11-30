-- Người được cấp quyền cập nhật phép cho mọi người (theo chi nhánh hoặc tất cả) + nhật ký sửa đơn phép
CREATE TABLE `LeaveEditor` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `employeeId` INT NOT NULL,
  `brand` ENUM('TBD', 'TMP') NULL,
  `grantedById` INT NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `LeaveEditor_employeeId_key`(`employeeId`),
  INDEX `LeaveEditor_grantedById_idx`(`grantedById`),
  PRIMARY KEY (`id`),
  CONSTRAINT `LeaveEditor_employeeId_fkey` FOREIGN KEY (`employeeId`) REFERENCES `Employee`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `LeaveEditor_grantedById_fkey` FOREIGN KEY (`grantedById`) REFERENCES `Employee`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `LeaveEditLog` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `leaveRequestId` INT NOT NULL,
  `editedById` INT NOT NULL,
  `editedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `note` VARCHAR(500) NOT NULL,
  `before` TEXT NOT NULL,
  `after` TEXT NOT NULL,
  INDEX `LeaveEditLog_leaveRequestId_idx`(`leaveRequestId`),
  INDEX `LeaveEditLog_editedById_idx`(`editedById`),
  PRIMARY KEY (`id`),
  CONSTRAINT `LeaveEditLog_leaveRequestId_fkey` FOREIGN KEY (`leaveRequestId`) REFERENCES `LeaveRequest`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `LeaveEditLog_editedById_fkey` FOREIGN KEY (`editedById`) REFERENCES `Employee`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
