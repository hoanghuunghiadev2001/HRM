-- Người được Admin cho RÚT đề xuất xe (xe nội bộ VEHICLE + đặt xe GSM VEHICLE_GRAB),
-- kể cả khi đề xuất đã được duyệt xong. Bắt buộc nhập lý do, hệ thống báo cho người liên quan.
-- brand NULL = tất cả chi nhánh; TBD / TMP = chỉ đề xuất của người đề xuất thuộc chi nhánh đó.
CREATE TABLE `ProposalVehicleCanceller` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `employeeId` INT NOT NULL,
  `brand` ENUM('TBD', 'TMP') NULL,
  `grantedById` INT NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `ProposalVehicleCanceller_employeeId_key`(`employeeId`),
  INDEX `ProposalVehicleCanceller_grantedById_idx`(`grantedById`),
  PRIMARY KEY (`id`),
  CONSTRAINT `ProposalVehicleCanceller_employeeId_fkey` FOREIGN KEY (`employeeId`) REFERENCES `Employee`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ProposalVehicleCanceller_grantedById_fkey` FOREIGN KEY (`grantedById`) REFERENCES `Employee`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
