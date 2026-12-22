-- AlterTable
ALTER TABLE `checkoutdraft` ADD COLUMN `marketingConsentAt` DATETIME(3) NULL,
    ADD COLUMN `marketingConsentOptIn` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `marketingConsentVersion` VARCHAR(40) NULL,
    ADD COLUMN `returnRefundPolicyVersion` VARCHAR(40) NULL,
    ADD COLUMN `shippingPolicyVersion` VARCHAR(40) NULL;

-- AlterTable
ALTER TABLE `enquiry` ADD COLUMN `anonymizedAt` DATETIME(3) NULL,
    ADD COLUMN `legalHold` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `privacyPolicyVersion` VARCHAR(40) NULL,
    ADD COLUMN `resolvedAt` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `order` ADD COLUMN `returnRefundPolicyVersion` VARCHAR(40) NULL,
    ADD COLUMN `shippingPolicyVersion` VARCHAR(40) NULL;

-- CreateTable
CREATE TABLE `WebsitePolicy` (
    `id` VARCHAR(30) NOT NULL,
    `policyType` ENUM('PRIVACY_POLICY', 'TERMS_AND_CONDITIONS', 'SHIPPING_POLICY', 'RETURN_REFUND_POLICY') NOT NULL,
    `slug` VARCHAR(80) NOT NULL,
    `currentPublishedVersionId` VARCHAR(30) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `WebsitePolicy_policyType_key`(`policyType`),
    UNIQUE INDEX `WebsitePolicy_slug_key`(`slug`),
    UNIQUE INDEX `WebsitePolicy_currentPublishedVersionId_key`(`currentPublishedVersionId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `WebsitePolicyVersion` (
    `id` VARCHAR(30) NOT NULL,
    `policyId` VARCHAR(30) NOT NULL,
    `versionNumber` INTEGER NOT NULL,
    `versionCode` VARCHAR(40) NOT NULL,
    `status` ENUM('DRAFT', 'PUBLISHED', 'ARCHIVED') NOT NULL DEFAULT 'DRAFT',
    `title` VARCHAR(200) NOT NULL,
    `summary` VARCHAR(500) NOT NULL,
    `contentHtml` LONGTEXT NOT NULL,
    `changeSummary` VARCHAR(500) NULL,
    `seoTitle` VARCHAR(160) NULL,
    `seoDescription` VARCHAR(320) NULL,
    `isCompleteLegalText` BOOLEAN NOT NULL DEFAULT false,
    `ownerEdited` BOOLEAN NOT NULL DEFAULT false,
    `effectiveAt` DATETIME(3) NULL,
    `publishedAt` DATETIME(3) NULL,
    `publishedByLabel` VARCHAR(120) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `WebsitePolicyVersion_policyId_status_effectiveAt_idx`(`policyId`, `status`, `effectiveAt`),
    UNIQUE INDEX `WebsitePolicyVersion_policyId_versionNumber_key`(`policyId`, `versionNumber`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `WebsitePolicyAuditLog` (
    `id` VARCHAR(30) NOT NULL,
    `policyId` VARCHAR(30) NOT NULL,
    `versionId` VARCHAR(30) NOT NULL,
    `action` ENUM('CREATED', 'DRAFT_UPDATED', 'PUBLISHED', 'ARCHIVED', 'RESTORED_AS_DRAFT') NOT NULL,
    `actorLabel` VARCHAR(120) NULL,
    `note` VARCHAR(500) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `WebsitePolicyAuditLog_policyId_createdAt_idx`(`policyId`, `createdAt`),
    INDEX `WebsitePolicyAuditLog_versionId_idx`(`versionId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `MarketingConsentRecord` (
    `id` VARCHAR(30) NOT NULL,
    `email` VARCHAR(254) NOT NULL,
    `fullName` VARCHAR(120) NULL,
    `consented` BOOLEAN NOT NULL,
    `source` ENUM('CHECKOUT', 'ENQUIRY', 'MANUAL') NOT NULL,
    `wordingVersion` VARCHAR(40) NOT NULL,
    `wordingText` VARCHAR(500) NOT NULL,
    `orderId` VARCHAR(30) NULL,
    `checkoutDraftId` VARCHAR(30) NULL,
    `consentedAt` DATETIME(3) NULL,
    `withdrawnAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `MarketingConsentRecord_orderId_key`(`orderId`),
    INDEX `MarketingConsentRecord_email_createdAt_idx`(`email`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `WebsitePolicyVersion` ADD CONSTRAINT `WebsitePolicyVersion_policyId_fkey` FOREIGN KEY (`policyId`) REFERENCES `WebsitePolicy`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `WebsitePolicyAuditLog` ADD CONSTRAINT `WebsitePolicyAuditLog_policyId_fkey` FOREIGN KEY (`policyId`) REFERENCES `WebsitePolicy`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `WebsitePolicyAuditLog` ADD CONSTRAINT `WebsitePolicyAuditLog_versionId_fkey` FOREIGN KEY (`versionId`) REFERENCES `WebsitePolicyVersion`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `MarketingConsentRecord` ADD CONSTRAINT `MarketingConsentRecord_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `Order`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;


ALTER TABLE `WebsitePolicyVersion` ADD CONSTRAINT `WebsitePolicyVersion_versionNumber_positive` CHECK (`versionNumber` >= 1);
