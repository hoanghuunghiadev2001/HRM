-- Đề xuất xe nội bộ: chọn nhiều xe, nhiều khung giờ trong 1 đề xuất
CREATE TABLE `ProposalVehicleBooking` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `proposalId` INT NOT NULL,
  `vehicleId` INT NOT NULL,
  `startAt` DATETIME(3) NOT NULL,
  `endAt` DATETIME(3) NOT NULL,
  INDEX `ProposalVehicleBooking_proposalId_idx`(`proposalId`),
  INDEX `ProposalVehicleBooking_vehicleId_startAt_endAt_idx`(`vehicleId`, `startAt`, `endAt`),
  PRIMARY KEY (`id`),
  CONSTRAINT `ProposalVehicleBooking_proposalId_fkey` FOREIGN KEY (`proposalId`) REFERENCES `Proposal`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ProposalVehicleBooking_vehicleId_fkey` FOREIGN KEY (`vehicleId`) REFERENCES `Vehicle`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
