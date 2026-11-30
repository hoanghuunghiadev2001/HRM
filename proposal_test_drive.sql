-- Đề xuất xe nội bộ dùng cho khách lái thử: chỉ đánh dấu (không lưu thông tin khách)
ALTER TABLE `Proposal`
  ADD COLUMN `testDrive` BOOLEAN NOT NULL DEFAULT false,
  ALGORITHM=INSTANT;

-- Bảng Proposal nhỏ nên tạo chỉ mục xong ngay
CREATE INDEX `Proposal_testDrive_idx` ON `Proposal`(`testDrive`);
