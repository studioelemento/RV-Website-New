-- AlterTable
ALTER TABLE `PaymentAttempt` ADD COLUMN `integrationMode` ENUM('TEST', 'LIVE') NULL,
    ADD COLUMN `providerKeyIdHint` VARCHAR(32) NULL;

-- CreateTable
CREATE TABLE `ServiceIntegration` (
    `id` VARCHAR(30) NOT NULL,
    `provider` ENUM('RAZORPAY', 'SMTP', 'CLOUDFLARE_TURNSTILE', 'GOOGLE_ANALYTICS') NOT NULL,
    `isEnabled` BOOLEAN NOT NULL DEFAULT false,
    `mode` ENUM('TEST', 'LIVE') NOT NULL DEFAULT 'TEST',
    `configJson` JSON NULL,
    `lastVerifiedAt` DATETIME(3) NULL,
    `lastVerificationStatus` VARCHAR(30) NULL,
    `lastVerificationMessage` VARCHAR(400) NULL,
    `updatedByAdminId` VARCHAR(30) NULL,
    `updatedByEmail` VARCHAR(254) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ServiceIntegration_provider_key`(`provider`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `IntegrationSecret` (
    `id` VARCHAR(30) NOT NULL,
    `integrationId` VARCHAR(30) NOT NULL,
    `environment` ENUM('TEST', 'LIVE') NOT NULL,
    `secretKey` VARCHAR(60) NOT NULL,
    `ciphertext` TEXT NOT NULL,
    `iv` VARCHAR(64) NOT NULL,
    `authTag` VARCHAR(64) NOT NULL,
    `keyVersion` INTEGER NOT NULL DEFAULT 1,
    `maskedHint` VARCHAR(32) NULL,
    `rotatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedByAdminId` VARCHAR(30) NULL,
    `updatedByEmail` VARCHAR(254) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `IntegrationSecret_integrationId_environment_idx`(`integrationId`, `environment`),
    UNIQUE INDEX `IntegrationSecret_integrationId_environment_secretKey_key`(`integrationId`, `environment`, `secretKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `IntegrationSecret` ADD CONSTRAINT `IntegrationSecret_integrationId_fkey` FOREIGN KEY (`integrationId`) REFERENCES `ServiceIntegration`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
