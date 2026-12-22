-- CreateTable
CREATE TABLE `BusinessCalendarSettings` (
    `id` VARCHAR(30) NOT NULL DEFAULT 'default',
    `timezone` VARCHAR(60) NOT NULL DEFAULT 'Asia/Kolkata',
    `workdaysMask` INTEGER NOT NULL DEFAULT 31,
    `dispatchMinBusinessDays` INTEGER NOT NULL DEFAULT 1,
    `dispatchMaxBusinessDays` INTEGER NOT NULL DEFAULT 2,
    `refundInitiationBusinessDays` INTEGER NOT NULL DEFAULT 5,
    `updatedByAdminId` VARCHAR(30) NULL,
    `updatedByEmail` VARCHAR(254) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `BusinessHoliday` (
    `id` VARCHAR(30) NOT NULL,
    `holidayDate` CHAR(10) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `notes` VARCHAR(300) NULL,
    `createdByAdminId` VARCHAR(30) NULL,
    `createdByEmail` VARCHAR(254) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `BusinessHoliday_holidayDate_key`(`holidayDate`),
    INDEX `BusinessHoliday_isActive_holidayDate_idx`(`isActive`, `holidayDate`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `SupplierInvoiceSettings` (
    `id` VARCHAR(30) NOT NULL DEFAULT 'default',
    `legalBusinessName` VARCHAR(200) NULL,
    `tradingName` VARCHAR(200) NULL,
    `registeredAddressLine1` VARCHAR(300) NULL,
    `registeredAddressLine2` VARCHAR(300) NULL,
    `city` VARCHAR(120) NULL,
    `stateCode` CHAR(2) NULL,
    `stateName` VARCHAR(80) NULL,
    `postalCode` VARCHAR(12) NULL,
    `gstin` CHAR(15) NULL,
    `pan` CHAR(10) NULL,
    `registrationCategory` ENUM('UNSPECIFIED', 'REGULAR', 'COMPOSITION', 'UNREGISTERED') NOT NULL DEFAULT 'UNSPECIFIED',
    `contactEmail` VARCHAR(254) NULL,
    `contactPhone` VARCHAR(30) NULL,
    `websiteUrl` VARCHAR(200) NULL,
    `invoiceSeriesPrefix` VARCHAR(6) NOT NULL DEFAULT 'RVB/I',
    `creditNoteSeriesPrefix` VARCHAR(6) NOT NULL DEFAULT 'RVB/C',
    `eInvoicingApplicable` BOOLEAN NOT NULL DEFAULT false,
    `hsnMinDigits` INTEGER NOT NULL DEFAULT 4,
    `footerNote` VARCHAR(500) NULL,
    `issuanceEnabled` BOOLEAN NOT NULL DEFAULT false,
    `verifiedByOwnerAt` DATETIME(3) NULL,
    `logoPath` VARCHAR(255) NULL,
    `updatedByAdminId` VARCHAR(30) NULL,
    `updatedByEmail` VARCHAR(254) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `DocumentSequence` (
    `id` VARCHAR(30) NOT NULL,
    `documentType` ENUM('TAX_INVOICE', 'CREDIT_NOTE') NOT NULL,
    `financialYear` VARCHAR(7) NOT NULL,
    `seriesPrefix` VARCHAR(10) NOT NULL,
    `isPreviewFixture` BOOLEAN NOT NULL DEFAULT false,
    `lastSequence` INTEGER NOT NULL DEFAULT 0,
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `DocumentSequence_documentType_financialYear_seriesPrefix_isP_key`(`documentType`, `financialYear`, `seriesPrefix`, `isPreviewFixture`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `TaxInvoice` (
    `id` VARCHAR(30) NOT NULL,
    `documentNumber` VARCHAR(16) NOT NULL,
    `financialYear` VARCHAR(7) NOT NULL,
    `seriesPrefix` VARCHAR(10) NOT NULL,
    `sequenceNumber` INTEGER NOT NULL,
    `orderId` VARCHAR(30) NOT NULL,
    `status` ENUM('DRAFT', 'ISSUED', 'CANCELLED') NOT NULL DEFAULT 'ISSUED',
    `isPreviewFixture` BOOLEAN NOT NULL DEFAULT false,
    `issueDate` DATETIME(3) NOT NULL,
    `currency` CHAR(3) NOT NULL DEFAULT 'INR',
    `placeOfSupplyStateCode` CHAR(2) NOT NULL,
    `placeOfSupplyStateName` VARCHAR(80) NOT NULL,
    `taxSupplyType` ENUM('INTRA_STATE', 'INTER_STATE', 'UNCONFIGURED') NOT NULL,
    `supplierSnapshotJson` JSON NOT NULL,
    `recipientSnapshotJson` JSON NOT NULL,
    `billingAddressJson` JSON NOT NULL,
    `deliveryAddressJson` JSON NOT NULL,
    `productSubtotalInr` DECIMAL(12, 2) NOT NULL,
    `couponDiscountInr` DECIMAL(12, 2) NOT NULL,
    `productTaxableAmountInr` DECIMAL(12, 2) NOT NULL,
    `cgstAmountInr` DECIMAL(12, 2) NOT NULL,
    `sgstAmountInr` DECIMAL(12, 2) NOT NULL,
    `utgstAmountInr` DECIMAL(12, 2) NOT NULL,
    `igstAmountInr` DECIMAL(12, 2) NOT NULL,
    `productTaxAmountInr` DECIMAL(12, 2) NOT NULL,
    `shippingChargeInr` DECIMAL(12, 2) NOT NULL,
    `invoiceTotalInr` DECIMAL(12, 2) NOT NULL,
    `shippingTaxTreatmentNote` VARCHAR(300) NOT NULL,
    `issuedByAdminId` VARCHAR(30) NULL,
    `issuedByEmail` VARCHAR(254) NULL,
    `idempotencyKey` CHAR(36) NULL,
    `notes` VARCHAR(500) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `TaxInvoice_documentNumber_key`(`documentNumber`),
    UNIQUE INDEX `TaxInvoice_idempotencyKey_key`(`idempotencyKey`),
    INDEX `TaxInvoice_orderId_status_idx`(`orderId`, `status`),
    INDEX `TaxInvoice_financialYear_issueDate_idx`(`financialYear`, `issueDate`),
    INDEX `TaxInvoice_isPreviewFixture_status_issueDate_idx`(`isPreviewFixture`, `status`, `issueDate`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `TaxInvoiceItem` (
    `id` VARCHAR(30) NOT NULL,
    `invoiceId` VARCHAR(30) NOT NULL,
    `orderItemId` VARCHAR(30) NOT NULL,
    `productName` VARCHAR(200) NOT NULL,
    `sku` VARCHAR(100) NOT NULL,
    `hsnCode` VARCHAR(12) NOT NULL,
    `unitLabel` VARCHAR(20) NOT NULL DEFAULT 'NOS',
    `quantity` INTEGER NOT NULL,
    `unitPriceInr` DECIMAL(12, 2) NOT NULL,
    `discountAllocatedInr` DECIMAL(12, 2) NOT NULL,
    `taxableAmountInr` DECIMAL(12, 2) NOT NULL,
    `gstRate` DECIMAL(5, 2) NOT NULL,
    `cgstAmountInr` DECIMAL(12, 2) NOT NULL,
    `sgstAmountInr` DECIMAL(12, 2) NOT NULL,
    `utgstAmountInr` DECIMAL(12, 2) NOT NULL,
    `igstAmountInr` DECIMAL(12, 2) NOT NULL,
    `gstAmountInr` DECIMAL(12, 2) NOT NULL,
    `lineTotalInr` DECIMAL(12, 2) NOT NULL,

    INDEX `TaxInvoiceItem_orderItemId_idx`(`orderItemId`),
    UNIQUE INDEX `TaxInvoiceItem_invoiceId_orderItemId_key`(`invoiceId`, `orderItemId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CreditNote` (
    `id` VARCHAR(30) NOT NULL,
    `documentNumber` VARCHAR(16) NOT NULL,
    `financialYear` VARCHAR(7) NOT NULL,
    `seriesPrefix` VARCHAR(10) NOT NULL,
    `sequenceNumber` INTEGER NOT NULL,
    `invoiceId` VARCHAR(30) NOT NULL,
    `orderId` VARCHAR(30) NOT NULL,
    `returnCaseId` VARCHAR(30) NULL,
    `refundId` VARCHAR(30) NULL,
    `kind` ENUM('GST_CREDIT_NOTE', 'COMMERCIAL_ADJUSTMENT') NOT NULL DEFAULT 'GST_CREDIT_NOTE',
    `status` ENUM('DRAFT', 'ISSUED', 'CANCELLED') NOT NULL DEFAULT 'ISSUED',
    `isPreviewFixture` BOOLEAN NOT NULL DEFAULT false,
    `issueDate` DATETIME(3) NOT NULL,
    `originalInvoiceDate` DATETIME(3) NOT NULL,
    `statutoryDeadlineDate` DATETIME(3) NULL,
    `taxReductionEligible` BOOLEAN NOT NULL DEFAULT true,
    `reason` VARCHAR(500) NOT NULL,
    `currency` CHAR(3) NOT NULL DEFAULT 'INR',
    `taxableAdjustmentInr` DECIMAL(12, 2) NOT NULL,
    `cgstAdjustmentInr` DECIMAL(12, 2) NOT NULL,
    `sgstAdjustmentInr` DECIMAL(12, 2) NOT NULL,
    `utgstAdjustmentInr` DECIMAL(12, 2) NOT NULL,
    `igstAdjustmentInr` DECIMAL(12, 2) NOT NULL,
    `totalTaxAdjustmentInr` DECIMAL(12, 2) NOT NULL,
    `creditNoteTotalInr` DECIMAL(12, 2) NOT NULL,
    `issuedByAdminId` VARCHAR(30) NULL,
    `issuedByEmail` VARCHAR(254) NULL,
    `idempotencyKey` CHAR(36) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `CreditNote_documentNumber_key`(`documentNumber`),
    UNIQUE INDEX `CreditNote_idempotencyKey_key`(`idempotencyKey`),
    INDEX `CreditNote_invoiceId_status_idx`(`invoiceId`, `status`),
    INDEX `CreditNote_orderId_status_idx`(`orderId`, `status`),
    INDEX `CreditNote_financialYear_issueDate_idx`(`financialYear`, `issueDate`),
    INDEX `CreditNote_isPreviewFixture_status_idx`(`isPreviewFixture`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CreditNoteItem` (
    `id` VARCHAR(30) NOT NULL,
    `creditNoteId` VARCHAR(30) NOT NULL,
    `invoiceItemId` VARCHAR(30) NOT NULL,
    `quantity` INTEGER NOT NULL,
    `taxableAdjustmentInr` DECIMAL(12, 2) NOT NULL,
    `cgstAdjustmentInr` DECIMAL(12, 2) NOT NULL,
    `sgstAdjustmentInr` DECIMAL(12, 2) NOT NULL,
    `utgstAdjustmentInr` DECIMAL(12, 2) NOT NULL,
    `igstAdjustmentInr` DECIMAL(12, 2) NOT NULL,
    `gstAdjustmentInr` DECIMAL(12, 2) NOT NULL,
    `lineTotalAdjustmentInr` DECIMAL(12, 2) NOT NULL,

    INDEX `CreditNoteItem_invoiceItemId_idx`(`invoiceItemId`),
    UNIQUE INDEX `CreditNoteItem_creditNoteId_invoiceItemId_key`(`creditNoteId`, `invoiceItemId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `InvoiceDocumentHistory` (
    `id` VARCHAR(30) NOT NULL,
    `invoiceId` VARCHAR(30) NULL,
    `creditNoteId` VARCHAR(30) NULL,
    `action` VARCHAR(60) NOT NULL,
    `note` VARCHAR(500) NULL,
    `actorAdminId` VARCHAR(30) NULL,
    `actorEmail` VARCHAR(254) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `InvoiceDocumentHistory_invoiceId_createdAt_idx`(`invoiceId`, `createdAt`),
    INDEX `InvoiceDocumentHistory_creditNoteId_createdAt_idx`(`creditNoteId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CustomerProfileNote` (
    `id` VARCHAR(30) NOT NULL,
    `identityKey` VARCHAR(254) NOT NULL,
    `displayNameOverride` VARCHAR(120) NULL,
    `phoneOverride` VARCHAR(24) NULL,
    `internalNote` VARCHAR(1000) NULL,
    `updatedByAdminId` VARCHAR(30) NULL,
    `updatedByEmail` VARCHAR(254) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `CustomerProfileNote_identityKey_key`(`identityKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `TaxInvoice` ADD CONSTRAINT `TaxInvoice_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `Order`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TaxInvoiceItem` ADD CONSTRAINT `TaxInvoiceItem_invoiceId_fkey` FOREIGN KEY (`invoiceId`) REFERENCES `TaxInvoice`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TaxInvoiceItem` ADD CONSTRAINT `TaxInvoiceItem_orderItemId_fkey` FOREIGN KEY (`orderItemId`) REFERENCES `OrderItem`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CreditNote` ADD CONSTRAINT `CreditNote_invoiceId_fkey` FOREIGN KEY (`invoiceId`) REFERENCES `TaxInvoice`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CreditNote` ADD CONSTRAINT `CreditNote_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `Order`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CreditNote` ADD CONSTRAINT `CreditNote_returnCaseId_fkey` FOREIGN KEY (`returnCaseId`) REFERENCES `ReturnCase`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CreditNote` ADD CONSTRAINT `CreditNote_refundId_fkey` FOREIGN KEY (`refundId`) REFERENCES `OrderRefund`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CreditNoteItem` ADD CONSTRAINT `CreditNoteItem_creditNoteId_fkey` FOREIGN KEY (`creditNoteId`) REFERENCES `CreditNote`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CreditNoteItem` ADD CONSTRAINT `CreditNoteItem_invoiceItemId_fkey` FOREIGN KEY (`invoiceItemId`) REFERENCES `TaxInvoiceItem`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `InvoiceDocumentHistory` ADD CONSTRAINT `InvoiceDocumentHistory_invoiceId_fkey` FOREIGN KEY (`invoiceId`) REFERENCES `TaxInvoice`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `InvoiceDocumentHistory` ADD CONSTRAINT `InvoiceDocumentHistory_creditNoteId_fkey` FOREIGN KEY (`creditNoteId`) REFERENCES `CreditNote`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- Phase 9B CHECK constraints
ALTER TABLE `BusinessCalendarSettings`
  ADD CONSTRAINT `BusinessCalendarSettings_workdaysMask_range` CHECK (`workdaysMask` >= 1 AND `workdaysMask` <= 127),
  ADD CONSTRAINT `BusinessCalendarSettings_dispatch_days_valid` CHECK (`dispatchMinBusinessDays` >= 0 AND `dispatchMaxBusinessDays` >= `dispatchMinBusinessDays`),
  ADD CONSTRAINT `BusinessCalendarSettings_refund_days_positive` CHECK (`refundInitiationBusinessDays` >= 1);

ALTER TABLE `SupplierInvoiceSettings`
  ADD CONSTRAINT `SupplierInvoiceSettings_hsnMinDigits_valid` CHECK (`hsnMinDigits` IN (4, 6, 8));

ALTER TABLE `DocumentSequence`
  ADD CONSTRAINT `DocumentSequence_lastSequence_nonneg` CHECK (`lastSequence` >= 0);

ALTER TABLE `TaxInvoice`
  ADD CONSTRAINT `TaxInvoice_sequenceNumber_positive` CHECK (`sequenceNumber` >= 1),
  ADD CONSTRAINT `TaxInvoice_totals_nonneg` CHECK (`productSubtotalInr` >= 0 AND `couponDiscountInr` >= 0 AND `productTaxableAmountInr` >= 0 AND `productTaxAmountInr` >= 0 AND `shippingChargeInr` >= 0 AND `invoiceTotalInr` >= 0);

ALTER TABLE `TaxInvoiceItem`
  ADD CONSTRAINT `TaxInvoiceItem_quantity_positive` CHECK (`quantity` >= 1),
  ADD CONSTRAINT `TaxInvoiceItem_amounts_nonneg` CHECK (`unitPriceInr` >= 0 AND `discountAllocatedInr` >= 0 AND `taxableAmountInr` >= 0 AND `gstAmountInr` >= 0 AND `lineTotalInr` >= 0);

ALTER TABLE `CreditNote`
  ADD CONSTRAINT `CreditNote_sequenceNumber_positive` CHECK (`sequenceNumber` >= 1),
  ADD CONSTRAINT `CreditNote_totals_nonneg` CHECK (`taxableAdjustmentInr` >= 0 AND `totalTaxAdjustmentInr` >= 0 AND `creditNoteTotalInr` >= 0);

ALTER TABLE `CreditNoteItem`
  ADD CONSTRAINT `CreditNoteItem_quantity_positive` CHECK (`quantity` >= 1),
  ADD CONSTRAINT `CreditNoteItem_amounts_nonneg` CHECK (`taxableAdjustmentInr` >= 0 AND `gstAdjustmentInr` >= 0 AND `lineTotalAdjustmentInr` >= 0);
