-- CreateTable
CREATE TABLE `CheckoutDraft` (
    `id` VARCHAR(30) NOT NULL,
    `source` ENUM('CART', 'BUY_NOW') NOT NULL,
    `status` ENUM('ACTIVE', 'VALIDATED', 'EXPIRED', 'CONVERTED') NOT NULL DEFAULT 'ACTIVE',
    `cartId` VARCHAR(30) NULL,
    `directPurchaseIntentId` VARCHAR(30) NULL,
    `fullName` VARCHAR(120) NULL,
    `email` VARCHAR(254) NULL,
    `mobile` VARCHAR(20) NULL,
    `deliveryCountry` CHAR(2) NOT NULL DEFAULT 'IN',
    `deliveryAddressLine1` VARCHAR(240) NULL,
    `deliveryLocality` VARCHAR(160) NULL,
    `deliveryLandmark` VARCHAR(160) NULL,
    `deliveryPostalCode` VARCHAR(10) NULL,
    `deliveryCity` VARCHAR(120) NULL,
    `deliveryStateCode` VARCHAR(10) NULL,
    `billingSameAsDelivery` BOOLEAN NOT NULL DEFAULT true,
    `billingFullName` VARCHAR(120) NULL,
    `billingCountry` CHAR(2) NOT NULL DEFAULT 'IN',
    `billingAddressLine1` VARCHAR(240) NULL,
    `billingLocality` VARCHAR(160) NULL,
    `billingLandmark` VARCHAR(160) NULL,
    `billingPostalCode` VARCHAR(10) NULL,
    `billingCity` VARCHAR(120) NULL,
    `billingStateCode` VARCHAR(10) NULL,
    `gstInvoiceRequested` BOOLEAN NOT NULL DEFAULT false,
    `businessLegalName` VARCHAR(160) NULL,
    `gstin` VARCHAR(15) NULL,
    `termsAndPrivacyAcknowledgedAt` DATETIME(3) NULL,
    `termsVersion` VARCHAR(40) NULL,
    `privacyPolicyVersion` VARCHAR(40) NULL,
    `validatedSubtotal` DECIMAL(12, 2) NULL,
    `validatedAt` DATETIME(3) NULL,
    `validationKey` CHAR(36) NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `convertedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `CheckoutDraft_cartId_key`(`cartId`),
    UNIQUE INDEX `CheckoutDraft_directPurchaseIntentId_key`(`directPurchaseIntentId`),
    INDEX `CheckoutDraft_status_expiresAt_idx`(`status`, `expiresAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `CheckoutDraft` ADD CONSTRAINT `CheckoutDraft_cartId_fkey` FOREIGN KEY (`cartId`) REFERENCES `Cart`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CheckoutDraft` ADD CONSTRAINT `CheckoutDraft_directPurchaseIntentId_fkey` FOREIGN KEY (`directPurchaseIntentId`) REFERENCES `DirectPurchaseIntent`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- Domain constraint for validated subtotal snapshot.
ALTER TABLE `CheckoutDraft` ADD CONSTRAINT `CheckoutDraft_validated_subtotal_valid` CHECK (`validatedSubtotal` IS NULL OR `validatedSubtotal` > 0);
