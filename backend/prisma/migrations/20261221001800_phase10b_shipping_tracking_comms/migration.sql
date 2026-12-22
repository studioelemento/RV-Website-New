-- DropIndex
DROP INDEX `NotificationEvent_status_createdAt_idx` ON `notificationevent`;

-- AlterTable
ALTER TABLE `notificationevent` ADD COLUMN `isSensitive` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `leaseExpiresAt` DATETIME(3) NULL,
    ADD COLUMN `leaseOwner` VARCHAR(80) NULL,
    ADD COLUMN `maskedRecipient` VARCHAR(120) NULL,
    ADD COLUMN `maxAttempts` INTEGER NOT NULL DEFAULT 5,
    ADD COLUMN `nextAttemptAt` DATETIME(3) NULL,
    ADD COLUMN `providerMessageId` VARCHAR(180) NULL,
    ADD COLUMN `referenceCode` VARCHAR(60) NULL,
    ADD COLUMN `sentAt` DATETIME(3) NULL,
    ADD COLUMN `templateKey` VARCHAR(80) NULL,
    MODIFY `status` ENUM('PENDING', 'PROCESSING', 'SENT', 'DISPATCHED', 'FAILED', 'RETRY_SCHEDULED', 'PERMANENTLY_FAILED', 'SKIPPED_DEV') NOT NULL DEFAULT 'PENDING';

-- AlterTable
ALTER TABLE `shippingweightslab` ADD COLUMN `archivedAt` DATETIME(3) NULL;

-- CreateTable
CREATE TABLE `CourierPartner` (
    `id` VARCHAR(30) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `trackingUrlTemplate` VARCHAR(512) NULL,
    `websiteUrl` VARCHAR(512) NULL,
    `supportPhone` VARCHAR(40) NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `displayOrder` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `CourierPartner_name_key`(`name`),
    INDEX `CourierPartner_isActive_displayOrder_idx`(`isActive`, `displayOrder`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `OrderTrackingOtpChallenge` (
    `id` VARCHAR(30) NOT NULL,
    `orderId` VARCHAR(30) NOT NULL,
    `orderReference` VARCHAR(32) NOT NULL,
    `emailNormalized` VARCHAR(254) NOT NULL,
    `otpHash` CHAR(64) NOT NULL,
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `maxAttempts` INTEGER NOT NULL DEFAULT 5,
    `expiresAt` DATETIME(3) NOT NULL,
    `consumedAt` DATETIME(3) NULL,
    `invalidatedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `OrderTrackingOtpChallenge_orderId_emailNormalized_createdAt_idx`(`orderId`, `emailNormalized`, `createdAt`),
    INDEX `OrderTrackingOtpChallenge_expiresAt_idx`(`expiresAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `OrderTrackingAccessLink` (
    `id` VARCHAR(30) NOT NULL,
    `orderId` VARCHAR(30) NOT NULL,
    `orderReference` VARCHAR(32) NOT NULL,
    `tokenHash` CHAR(64) NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `revokedAt` DATETIME(3) NULL,
    `lastExchangedAt` DATETIME(3) NULL,
    `exchangeCount` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `OrderTrackingAccessLink_tokenHash_key`(`tokenHash`),
    INDEX `OrderTrackingAccessLink_orderId_expiresAt_idx`(`orderId`, `expiresAt`),
    INDEX `OrderTrackingAccessLink_expiresAt_idx`(`expiresAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `EmailTemplate` (
    `id` VARCHAR(30) NOT NULL,
    `key` VARCHAR(80) NOT NULL,
    `category` ENUM('CUSTOMER', 'ADMIN') NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `subject` VARCHAR(240) NOT NULL,
    `bodyHtml` MEDIUMTEXT NOT NULL,
    `isEssential` BOOLEAN NOT NULL DEFAULT false,
    `isEnabled` BOOLEAN NOT NULL DEFAULT true,
    `version` INTEGER NOT NULL DEFAULT 1,
    `updatedByAdminId` VARCHAR(30) NULL,
    `updatedByEmail` VARCHAR(254) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `EmailTemplate_key_key`(`key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `EmailTemplateVersion` (
    `id` VARCHAR(30) NOT NULL,
    `templateId` VARCHAR(30) NOT NULL,
    `version` INTEGER NOT NULL,
    `subject` VARCHAR(240) NOT NULL,
    `bodyHtml` MEDIUMTEXT NOT NULL,
    `changedByAdminId` VARCHAR(30) NULL,
    `changedByEmail` VARCHAR(254) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `EmailTemplateVersion_templateId_version_key`(`templateId`, `version`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PersistentRateLimit` (
    `bucketKey` CHAR(64) NOT NULL,
    `namespace` VARCHAR(60) NOT NULL,
    `windowStart` DATETIME(3) NOT NULL,
    `count` INTEGER NOT NULL DEFAULT 1,
    `expiresAt` DATETIME(3) NOT NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `PersistentRateLimit_expiresAt_idx`(`expiresAt`),
    INDEX `PersistentRateLimit_namespace_expiresAt_idx`(`namespace`, `expiresAt`),
    PRIMARY KEY (`bucketKey`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ScheduledJobLock` (
    `jobName` VARCHAR(80) NOT NULL,
    `lockedBy` VARCHAR(100) NOT NULL,
    `lockedUntil` DATETIME(3) NOT NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`jobName`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ScheduledJobRun` (
    `id` VARCHAR(30) NOT NULL,
    `jobName` VARCHAR(80) NOT NULL,
    `status` ENUM('RUNNING', 'SUCCEEDED', 'FAILED', 'SKIPPED_LOCKED') NOT NULL,
    `startedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `finishedAt` DATETIME(3) NULL,
    `durationMs` INTEGER NULL,
    `summaryJson` JSON NULL,
    `errorMessage` VARCHAR(500) NULL,

    INDEX `ScheduledJobRun_jobName_startedAt_idx`(`jobName`, `startedAt`),
    INDEX `ScheduledJobRun_status_startedAt_idx`(`status`, `startedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `NotificationEvent_status_nextAttemptAt_createdAt_idx` ON `NotificationEvent`(`status`, `nextAttemptAt`, `createdAt`);

-- CreateIndex
CREATE INDEX `NotificationEvent_templateKey_createdAt_idx` ON `NotificationEvent`(`templateKey`, `createdAt`);

-- AddForeignKey
ALTER TABLE `EmailTemplateVersion` ADD CONSTRAINT `EmailTemplateVersion_templateId_fkey` FOREIGN KEY (`templateId`) REFERENCES `EmailTemplate`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
