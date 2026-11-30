-- Rút đề xuất khi chưa duyệt xong: thêm trạng thái "cancelled" + ai rút, lúc nào, lý do
-- Thêm giá trị vào cuối ENUM và thêm cột: làm tức thì, không chép lại bảng (MySQL 8.0+)
ALTER TABLE `Proposal`
  ADD COLUMN `cancelledAt` DATETIME(3) NULL,
  ADD COLUMN `cancelledById` INT NULL,
  ADD COLUMN `cancelReason` VARCHAR(500) NULL,
  MODIFY `status` ENUM('pending_signatures', 'waiting_approval', 'approved', 'rejected', 'cancelled') NOT NULL DEFAULT 'pending_signatures',
  ALGORITHM=INSTANT;

ALTER TABLE `Proposal`
  ADD INDEX `Proposal_cancelledById_fkey`(`cancelledById`),
  ADD CONSTRAINT `Proposal_cancelledById_fkey` FOREIGN KEY (`cancelledById`) REFERENCES `Employee`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
