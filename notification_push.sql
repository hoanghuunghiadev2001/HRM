-- Thông báo nổi (Web Push) + cài đặt bật/tắt mail, thông báo
CREATE TABLE `PushSubscription` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `employeeId` INT NOT NULL,
  `endpoint` VARCHAR(500) NOT NULL,
  `p256dh` VARCHAR(200) NOT NULL,
  `auth` VARCHAR(100) NOT NULL,
  `userAgent` VARCHAR(300) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `lastUsedAt` DATETIME(3) NULL,
  `failCount` INT NOT NULL DEFAULT 0,
  UNIQUE INDEX `PushSubscription_endpoint_key`(`endpoint`),
  INDEX `PushSubscription_employeeId_idx`(`employeeId`),
  PRIMARY KEY (`id`),
  CONSTRAINT `PushSubscription_employeeId_fkey` FOREIGN KEY (`employeeId`) REFERENCES `Employee`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `NotificationPreference` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `employeeId` INT NOT NULL,
  `emailEnabled` BOOLEAN NOT NULL DEFAULT true,
  `pushEnabled` BOOLEAN NOT NULL DEFAULT true,
  `updatedAt` DATETIME(3) NOT NULL,
  UNIQUE INDEX `NotificationPreference_employeeId_key`(`employeeId`),
  PRIMARY KEY (`id`),
  CONSTRAINT `NotificationPreference_employeeId_fkey` FOREIGN KEY (`employeeId`) REFERENCES `Employee`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
