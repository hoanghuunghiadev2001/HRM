-- Quyền xem TẤT CẢ đề xuất (brand NULL = tất cả chi nhánh).
-- Ngoài danh sách này (kể cả Admin), mỗi người chỉ xem đề xuất mình liên quan.
CREATE TABLE `ProposalViewer` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `employeeId` INT NOT NULL,
  `brand` ENUM('TBD', 'TMP') NULL,
  `grantedById` INT NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `ProposalViewer_employeeId_key`(`employeeId`),
  INDEX `ProposalViewer_grantedById_idx`(`grantedById`),
  PRIMARY KEY (`id`),
  CONSTRAINT `ProposalViewer_employeeId_fkey` FOREIGN KEY (`employeeId`) REFERENCES `Employee`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ProposalViewer_grantedById_fkey` FOREIGN KEY (`grantedById`) REFERENCES `Employee`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Giữ quyền đang có: 00016 và 00019 trước đây được gán cứng trong code để xem tất cả đề xuất
INSERT INTO `ProposalViewer` (`employeeId`, `brand`, `grantedById`)
SELECT e.`id`, NULL, 201 FROM `Employee` e WHERE e.`employeeCode` IN ('00016', '00019');
