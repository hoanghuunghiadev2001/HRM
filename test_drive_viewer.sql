-- Người được Admin cho xem Thống kê xe lái thử (brand NULL = tất cả chi nhánh)
CREATE TABLE `TestDriveViewer` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `employeeId` INT NOT NULL,
  `brand` ENUM('TBD', 'TMP') NULL,
  `grantedById` INT NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `TestDriveViewer_employeeId_key`(`employeeId`),
  INDEX `TestDriveViewer_grantedById_idx`(`grantedById`),
  PRIMARY KEY (`id`),
  CONSTRAINT `TestDriveViewer_employeeId_fkey` FOREIGN KEY (`employeeId`) REFERENCES `Employee`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `TestDriveViewer_grantedById_fkey` FOREIGN KEY (`grantedById`) REFERENCES `Employee`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
