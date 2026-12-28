ALTER TABLE `AdminAuthChallenge` ADD COLUMN `channel` VARCHAR(16) NOT NULL DEFAULT 'WEB';
ALTER TABLE `AdminSession` ADD COLUMN `channel` VARCHAR(16) NOT NULL DEFAULT 'WEB';
CREATE TABLE `AdminPushDevice` (
  `id` VARCHAR(30) NOT NULL, `adminUserId` VARCHAR(30) NOT NULL, `sessionId` VARCHAR(30) NOT NULL,
  `pushToken` VARCHAR(255) NOT NULL, `enabled` BOOLEAN NOT NULL DEFAULT true,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), `updatedAt` DATETIME(3) NOT NULL,
  UNIQUE INDEX `AdminPushDevice_pushToken_key` (`pushToken`), INDEX `AdminPushDevice_adminUserId_enabled_idx` (`adminUserId`,`enabled`), INDEX `AdminPushDevice_sessionId_idx` (`sessionId`), PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE TABLE `AdminMobileEvent` (
  `id` VARCHAR(30) NOT NULL, `eventKey` VARCHAR(180) NOT NULL, `kind` VARCHAR(20) NOT NULL,
  `recordId` VARCHAR(30) NOT NULL, `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), `expandedAt` DATETIME(3) NULL,
  UNIQUE INDEX `AdminMobileEvent_eventKey_key` (`eventKey`), INDEX `AdminMobileEvent_createdAt_idx` (`createdAt`), PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE TABLE `AdminPushDelivery` (
  `id` VARCHAR(30) NOT NULL, `eventId` VARCHAR(30) NOT NULL, `deviceId` VARCHAR(30) NOT NULL, `sessionId` VARCHAR(30) NOT NULL,
  `status` VARCHAR(24) NOT NULL DEFAULT 'PENDING', `attempts` INTEGER NOT NULL DEFAULT 0,
  `nextAttemptAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), `leaseUntil` DATETIME(3) NULL,
  `ticketId` VARCHAR(180) NULL, `lastError` VARCHAR(160) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), `updatedAt` DATETIME(3) NOT NULL,
  UNIQUE INDEX `AdminPushDelivery_eventId_deviceId_key` (`eventId`,`deviceId`), INDEX `AdminPushDelivery_status_nextAttemptAt_idx` (`status`,`nextAttemptAt`), PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `AdminPushDelivery` ADD CONSTRAINT `AdminPushDelivery_eventId_fkey` FOREIGN KEY (`eventId`) REFERENCES `AdminMobileEvent`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
