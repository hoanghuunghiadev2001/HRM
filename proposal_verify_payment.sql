-- Chống gian lận bản in đề xuất: mã xác thực (QR), đánh dấu đã thanh toán, nhật ký in, danh sách kế toán, vân tay file
-- Bảng File ~1GB: bắt buộc thêm cột tức thì, không chép lại bảng (MySQL 8.0+).
-- Nếu MySQL không làm tức thì được, lệnh báo lỗi thay vì khóa bảng.
ALTER TABLE `File` ADD COLUMN `sha256` CHAR(64) NULL, ALGORITHM=INSTANT;

ALTER TABLE `Proposal`
  ADD COLUMN `verifyCode` VARCHAR(16) NULL,
  ADD COLUMN `printCount` INT NOT NULL DEFAULT 0,
  ADD COLUMN `lastPrintedAt` DATETIME(3) NULL,
  ADD COLUMN `paidAt` DATETIME(3) NULL,
  ADD COLUMN `paidById` INT NULL,
  ADD COLUMN `paidNote` VARCHAR(255) NULL,
  ALGORITHM=INSTANT;

-- Bảng Proposal nhỏ (~2MB) nên thêm chỉ mục / khóa ngoại xong ngay
ALTER TABLE `Proposal`
  ADD UNIQUE INDEX `Proposal_verifyCode_key`(`verifyCode`),
  ADD INDEX `Proposal_paidById_fkey`(`paidById`),
  ADD CONSTRAINT `Proposal_paidById_fkey` FOREIGN KEY (`paidById`) REFERENCES `Employee`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE `ProposalPrintLog` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `proposalId` INT NOT NULL,
  `printedById` INT NOT NULL,
  `printedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `ProposalPrintLog_proposalId_idx`(`proposalId`),
  INDEX `ProposalPrintLog_printedById_idx`(`printedById`),
  PRIMARY KEY (`id`),
  CONSTRAINT `ProposalPrintLog_proposalId_fkey` FOREIGN KEY (`proposalId`) REFERENCES `Proposal`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ProposalPrintLog_printedById_fkey` FOREIGN KEY (`printedById`) REFERENCES `Employee`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `Accountant` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `employeeId` INT NOT NULL,
  `grantedById` INT NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `Accountant_employeeId_key`(`employeeId`),
  INDEX `Accountant_grantedById_idx`(`grantedById`),
  PRIMARY KEY (`id`),
  CONSTRAINT `Accountant_employeeId_fkey` FOREIGN KEY (`employeeId`) REFERENCES `Employee`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `Accountant_grantedById_fkey` FOREIGN KEY (`grantedById`) REFERENCES `Employee`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
