-- Hộp thông báo trong app
CREATE TABLE `UserNotification` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `employeeId` INT NOT NULL,
  `type` VARCHAR(50) NOT NULL DEFAULT 'EMAIL',
  `title` VARCHAR(200) NOT NULL,
  `body` TEXT NULL,
  `link` VARCHAR(300) NULL,
  `readAt` DATETIME(3) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `UserNotification_employeeId_readAt_idx`(`employeeId`, `readAt`),
  INDEX `UserNotification_employeeId_createdAt_idx`(`employeeId`, `createdAt`),
  PRIMARY KEY (`id`),
  CONSTRAINT `UserNotification_employeeId_fkey` FOREIGN KEY (`employeeId`) REFERENCES `Employee`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
