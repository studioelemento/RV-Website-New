-- AlterTable
ALTER TABLE `CancellationRequest` ADD COLUMN `policyVersion` VARCHAR(40) NULL,
    ADD COLUMN `refundId` VARCHAR(30) NULL,
    ADD COLUMN `reviewedByAdminId` VARCHAR(30) NULL,
    ADD COLUMN `reviewedByEmail` VARCHAR(254) NULL,
    ADD COLUMN `scope` VARCHAR(40) NOT NULL DEFAULT 'FULL_ORDER',
    MODIFY `status` ENUM('PENDING_REVIEW', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'WITHDRAWN') NOT NULL DEFAULT 'PENDING_REVIEW';

-- AlterTable
ALTER TABLE `Order` ADD COLUMN `deliveredAt` DATETIME(3) NULL,
    ADD COLUMN `packedAt` DATETIME(3) NULL,
    ADD COLUMN `shippedAt` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `OrderStatusHistory` ADD COLUMN `actorAdminId` VARCHAR(30) NULL,
    ADD COLUMN `actorEmail` VARCHAR(254) NULL,
    ADD COLUMN `customerFacing` BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE `OrderAddressCorrection` (
    `id` VARCHAR(30) NOT NULL,
    `orderId` VARCHAR(30) NOT NULL,
    `addressType` ENUM('DELIVERY', 'BILLING') NOT NULL,
    `originalSnapshotJson` JSON NOT NULL,
    `correctedSnapshotJson` JSON NOT NULL,
    `reason` VARCHAR(500) NOT NULL,
    `actorAdminId` VARCHAR(30) NULL,
    `actorEmail` VARCHAR(254) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `OrderAddressCorrection_orderId_createdAt_idx`(`orderId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `OrderShipment` (
    `id` VARCHAR(30) NOT NULL,
    `orderId` VARCHAR(30) NOT NULL,
    `returnCaseId` VARCHAR(30) NULL,
    `courierName` VARCHAR(120) NOT NULL,
    `trackingNumber` VARCHAR(120) NULL,
    `trackingUrl` VARCHAR(512) NULL,
    `dispatchDate` DATETIME(3) NULL,
    `estimatedDeliveryDate` DATETIME(3) NULL,
    `deliveredAt` DATETIME(3) NULL,
    `notes` VARCHAR(500) NULL,
    `isManualEntry` BOOLEAN NOT NULL DEFAULT true,
    `isReplacementShipment` BOOLEAN NOT NULL DEFAULT false,
    `recordedByAdminId` VARCHAR(30) NULL,
    `recordedByEmail` VARCHAR(254) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `OrderShipment_orderId_createdAt_idx`(`orderId`, `createdAt`),
    INDEX `OrderShipment_returnCaseId_idx`(`returnCaseId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `OrderNote` (
    `id` VARCHAR(30) NOT NULL,
    `orderId` VARCHAR(30) NOT NULL,
    `content` TEXT NOT NULL,
    `actorAdminId` VARCHAR(30) NULL,
    `actorEmail` VARCHAR(254) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `OrderNote_orderId_createdAt_idx`(`orderId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ReturnCase` (
    `id` VARCHAR(30) NOT NULL,
    `caseReference` VARCHAR(32) NOT NULL,
    `orderId` VARCHAR(30) NOT NULL,
    `issueCategory` ENUM('DAMAGED', 'INCORRECT', 'MISSING', 'DEFECTIVE', 'LEGAL_OTHER', 'CHANGE_OF_MIND') NOT NULL,
    `status` ENUM('RECEIVED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'RESOLUTION_IN_PROGRESS', 'RESOLVED') NOT NULL DEFAULT 'RECEIVED',
    `resolutionType` ENUM('REPLACEMENT', 'FULL_REFUND', 'PARTIAL_REFUND', 'OTHER_LAWFUL') NULL,
    `customerReason` VARCHAR(1000) NOT NULL,
    `customerResolutionSummary` VARCHAR(1000) NULL,
    `internalNotes` TEXT NULL,
    `returnShippingPaidByRv` BOOLEAN NOT NULL DEFAULT false,
    `policyVersion` VARCHAR(40) NULL,
    `assignedAdminId` VARCHAR(30) NULL,
    `assignedAdminEmail` VARCHAR(254) NULL,
    `decidedByAdminId` VARCHAR(30) NULL,
    `decidedByEmail` VARCHAR(254) NULL,
    `decidedAt` DATETIME(3) NULL,
    `resolvedAt` DATETIME(3) NULL,
    `isPreviewFixture` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ReturnCase_caseReference_key`(`caseReference`),
    INDEX `ReturnCase_orderId_createdAt_idx`(`orderId`, `createdAt`),
    INDEX `ReturnCase_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `ReturnCase_isPreviewFixture_status_idx`(`isPreviewFixture`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ReturnCaseItem` (
    `id` VARCHAR(30) NOT NULL,
    `returnCaseId` VARCHAR(30) NOT NULL,
    `orderItemId` VARCHAR(30) NOT NULL,
    `quantity` INTEGER NOT NULL,
    `restockedQuantity` INTEGER NOT NULL DEFAULT 0,
    `disposition` ENUM('PENDING_INSPECTION', 'RESTOCKED_SELLABLE', 'QUARANTINED_DAMAGED', 'EXPIRED_WRITEOFF', 'NOT_RETURNED') NOT NULL DEFAULT 'PENDING_INSPECTION',
    `notes` VARCHAR(500) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `ReturnCaseItem_orderItemId_idx`(`orderItemId`),
    UNIQUE INDEX `ReturnCaseItem_returnCaseId_orderItemId_key`(`returnCaseId`, `orderItemId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ReturnCaseEvent` (
    `id` VARCHAR(30) NOT NULL,
    `returnCaseId` VARCHAR(30) NOT NULL,
    `fromStatus` ENUM('RECEIVED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'RESOLUTION_IN_PROGRESS', 'RESOLVED') NULL,
    `toStatus` ENUM('RECEIVED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'RESOLUTION_IN_PROGRESS', 'RESOLVED') NOT NULL,
    `note` VARCHAR(500) NULL,
    `actorAdminId` VARCHAR(30) NULL,
    `actorEmail` VARCHAR(254) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ReturnCaseEvent_returnCaseId_createdAt_idx`(`returnCaseId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ReturnCaseEvidence` (
    `id` VARCHAR(30) NOT NULL,
    `returnCaseId` VARCHAR(30) NOT NULL,
    `storageKey` VARCHAR(500) NOT NULL,
    `originalFilename` VARCHAR(255) NOT NULL,
    `mimeType` VARCHAR(64) NOT NULL,
    `sizeBytes` INTEGER NOT NULL,
    `uploadedByType` VARCHAR(30) NOT NULL,
    `uploadedByAdminId` VARCHAR(30) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `ReturnCaseEvidence_storageKey_key`(`storageKey`),
    INDEX `ReturnCaseEvidence_returnCaseId_createdAt_idx`(`returnCaseId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `OrderRefund` (
    `id` VARCHAR(30) NOT NULL,
    `refundReference` VARCHAR(32) NOT NULL,
    `orderId` VARCHAR(30) NOT NULL,
    `paymentAttemptId` VARCHAR(30) NULL,
    `cancellationRequestId` VARCHAR(30) NULL,
    `returnCaseId` VARCHAR(30) NULL,
    `refundType` ENUM('FULL', 'PARTIAL') NOT NULL,
    `status` ENUM('REQUESTED', 'APPROVED', 'AWAITING_INITIATION', 'PROCESSING', 'COMPLETED', 'FAILED', 'CANCELLED', 'REJECTED') NOT NULL DEFAULT 'REQUESTED',
    `requestedAmountInr` DECIMAL(12, 2) NOT NULL,
    `approvedAmountInr` DECIMAL(12, 2) NULL,
    `confirmedRefundedAmountInr` DECIMAL(12, 2) NULL,
    `currency` CHAR(3) NOT NULL DEFAULT 'INR',
    `reason` VARCHAR(500) NOT NULL,
    `idempotencyKey` CHAR(36) NULL,
    `providerRefundReference` VARCHAR(100) NULL,
    `failureReason` VARCHAR(500) NULL,
    `requestedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `approvedAt` DATETIME(3) NULL,
    `initiatedAt` DATETIME(3) NULL,
    `initiationDeadlineAt` DATETIME(3) NULL,
    `completedAt` DATETIME(3) NULL,
    `failedAt` DATETIME(3) NULL,
    `requestedByAdminId` VARCHAR(30) NULL,
    `requestedByEmail` VARCHAR(254) NULL,
    `approvedByAdminId` VARCHAR(30) NULL,
    `approvedByEmail` VARCHAR(254) NULL,
    `isPreviewFixture` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `OrderRefund_refundReference_key`(`refundReference`),
    UNIQUE INDEX `OrderRefund_idempotencyKey_key`(`idempotencyKey`),
    UNIQUE INDEX `OrderRefund_providerRefundReference_key`(`providerRefundReference`),
    INDEX `OrderRefund_orderId_status_idx`(`orderId`, `status`),
    INDEX `OrderRefund_status_requestedAt_idx`(`status`, `requestedAt`),
    INDEX `OrderRefund_completedAt_idx`(`completedAt`),
    INDEX `OrderRefund_isPreviewFixture_status_idx`(`isPreviewFixture`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `OrderRefundItem` (
    `id` VARCHAR(30) NOT NULL,
    `refundId` VARCHAR(30) NOT NULL,
    `orderItemId` VARCHAR(30) NOT NULL,
    `quantity` INTEGER NOT NULL,
    `allocatedAmountInr` DECIMAL(12, 2) NOT NULL,

    INDEX `OrderRefundItem_orderItemId_idx`(`orderItemId`),
    UNIQUE INDEX `OrderRefundItem_refundId_orderItemId_key`(`refundId`, `orderItemId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `OrderRefundStatusHistory` (
    `id` VARCHAR(30) NOT NULL,
    `refundId` VARCHAR(30) NOT NULL,
    `fromStatus` ENUM('REQUESTED', 'APPROVED', 'AWAITING_INITIATION', 'PROCESSING', 'COMPLETED', 'FAILED', 'CANCELLED', 'REJECTED') NULL,
    `toStatus` ENUM('REQUESTED', 'APPROVED', 'AWAITING_INITIATION', 'PROCESSING', 'COMPLETED', 'FAILED', 'CANCELLED', 'REJECTED') NOT NULL,
    `note` VARCHAR(500) NULL,
    `actorType` VARCHAR(30) NOT NULL,
    `actorAdminId` VARCHAR(30) NULL,
    `actorEmail` VARCHAR(254) NULL,
    `providerRef` VARCHAR(100) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `OrderRefundStatusHistory_refundId_createdAt_idx`(`refundId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `NotificationEvent` (
    `id` VARCHAR(30) NOT NULL,
    `eventKey` VARCHAR(120) NOT NULL,
    `eventType` VARCHAR(80) NOT NULL,
    `orderId` VARCHAR(30) NULL,
    `targetEmail` VARCHAR(254) NULL,
    `targetMobile` VARCHAR(24) NULL,
    `payloadJson` JSON NOT NULL,
    `status` ENUM('PENDING', 'DISPATCHED', 'FAILED', 'SKIPPED_DEV') NOT NULL DEFAULT 'PENDING',
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `lastError` VARCHAR(500) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `NotificationEvent_eventKey_key`(`eventKey`),
    INDEX `NotificationEvent_orderId_createdAt_idx`(`orderId`, `createdAt`),
    INDEX `NotificationEvent_status_createdAt_idx`(`status`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `CancellationRequest_status_requestedAt_idx` ON `CancellationRequest`(`status`, `requestedAt`);

-- AddForeignKey
ALTER TABLE `OrderAddressCorrection` ADD CONSTRAINT `OrderAddressCorrection_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `Order`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `OrderShipment` ADD CONSTRAINT `OrderShipment_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `Order`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `OrderShipment` ADD CONSTRAINT `OrderShipment_returnCaseId_fkey` FOREIGN KEY (`returnCaseId`) REFERENCES `ReturnCase`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `OrderNote` ADD CONSTRAINT `OrderNote_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `Order`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ReturnCase` ADD CONSTRAINT `ReturnCase_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `Order`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ReturnCaseItem` ADD CONSTRAINT `ReturnCaseItem_returnCaseId_fkey` FOREIGN KEY (`returnCaseId`) REFERENCES `ReturnCase`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ReturnCaseItem` ADD CONSTRAINT `ReturnCaseItem_orderItemId_fkey` FOREIGN KEY (`orderItemId`) REFERENCES `OrderItem`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ReturnCaseEvent` ADD CONSTRAINT `ReturnCaseEvent_returnCaseId_fkey` FOREIGN KEY (`returnCaseId`) REFERENCES `ReturnCase`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ReturnCaseEvidence` ADD CONSTRAINT `ReturnCaseEvidence_returnCaseId_fkey` FOREIGN KEY (`returnCaseId`) REFERENCES `ReturnCase`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `OrderRefund` ADD CONSTRAINT `OrderRefund_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `Order`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `OrderRefund` ADD CONSTRAINT `OrderRefund_paymentAttemptId_fkey` FOREIGN KEY (`paymentAttemptId`) REFERENCES `PaymentAttempt`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `OrderRefund` ADD CONSTRAINT `OrderRefund_cancellationRequestId_fkey` FOREIGN KEY (`cancellationRequestId`) REFERENCES `CancellationRequest`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `OrderRefund` ADD CONSTRAINT `OrderRefund_returnCaseId_fkey` FOREIGN KEY (`returnCaseId`) REFERENCES `ReturnCase`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `OrderRefundItem` ADD CONSTRAINT `OrderRefundItem_refundId_fkey` FOREIGN KEY (`refundId`) REFERENCES `OrderRefund`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `OrderRefundItem` ADD CONSTRAINT `OrderRefundItem_orderItemId_fkey` FOREIGN KEY (`orderItemId`) REFERENCES `OrderItem`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `OrderRefundStatusHistory` ADD CONSTRAINT `OrderRefundStatusHistory_refundId_fkey` FOREIGN KEY (`refundId`) REFERENCES `OrderRefund`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `NotificationEvent` ADD CONSTRAINT `NotificationEvent_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `Order`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- CheckConstraints
ALTER TABLE `ReturnCaseItem`
  ADD CONSTRAINT `ReturnCaseItem_quantity_pos` CHECK (`quantity` >= 1),
  ADD CONSTRAINT `ReturnCaseItem_restocked_valid` CHECK (`restockedQuantity` >= 0 AND `restockedQuantity` <= `quantity`);

ALTER TABLE `ReturnCaseEvidence`
  ADD CONSTRAINT `ReturnCaseEvidence_sizeBytes_pos` CHECK (`sizeBytes` > 0);

ALTER TABLE `OrderRefund`
  ADD CONSTRAINT `OrderRefund_requested_pos` CHECK (`requestedAmountInr` > 0),
  ADD CONSTRAINT `OrderRefund_approved_pos` CHECK (`approvedAmountInr` IS NULL OR `approvedAmountInr` > 0),
  ADD CONSTRAINT `OrderRefund_confirmed_pos` CHECK (`confirmedRefundedAmountInr` IS NULL OR `confirmedRefundedAmountInr` >= 0);

ALTER TABLE `OrderRefundItem`
  ADD CONSTRAINT `OrderRefundItem_qty_pos` CHECK (`quantity` >= 1),
  ADD CONSTRAINT `OrderRefundItem_amount_nonneg` CHECK (`allocatedAmountInr` >= 0);

ALTER TABLE `NotificationEvent`
  ADD CONSTRAINT `NotificationEvent_attempts_nonneg` CHECK (`attempts` >= 0);
