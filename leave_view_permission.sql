-- Phân quyền xem "DS yêu cầu" theo phòng ban / theo nhân viên
CREATE TABLE `LeaveViewPermission` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `viewerId` INT NOT NULL,
  `departmentId` INT NULL,
  `targetId` INT NULL,
  `grantedById` INT NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `LeaveViewPermission_viewerId_idx`(`viewerId`),
  INDEX `LeaveViewPermission_departmentId_idx`(`departmentId`),
  INDEX `LeaveViewPermission_targetId_idx`(`targetId`),
  INDEX `LeaveViewPermission_grantedById_idx`(`grantedById`),
  PRIMARY KEY (`id`),
  CONSTRAINT `LeaveViewPermission_viewerId_fkey` FOREIGN KEY (`viewerId`) REFERENCES `Employee`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `LeaveViewPermission_departmentId_fkey` FOREIGN KEY (`departmentId`) REFERENCES `Department`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `LeaveViewPermission_targetId_fkey` FOREIGN KEY (`targetId`) REFERENCES `Employee`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `LeaveViewPermission_grantedById_fkey` FOREIGN KEY (`grantedById`) REFERENCES `Employee`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
