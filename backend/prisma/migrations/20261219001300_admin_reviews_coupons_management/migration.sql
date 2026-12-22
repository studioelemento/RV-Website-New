-- AlterTable
ALTER TABLE `AdminPreviewSnapshot` ADD COLUMN `revokedAt` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `Coupon` ADD COLUMN `archivedAt` DATETIME(3) NULL,
    ADD COLUMN `isDraft` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `perCustomerUsageLimit` INTEGER NULL;

-- AlterTable
ALTER TABLE `CouponRedemption` ADD COLUMN `customerEmailNormalized` VARCHAR(254) NULL,
    ADD COLUMN `customerMobileNormalized` VARCHAR(16) NULL;

-- AlterTable
ALTER TABLE `ReviewModerationHistory` ADD COLUMN `actorAdminId` VARCHAR(30) NULL,
    ADD COLUMN `actorEmail` VARCHAR(254) NULL;

-- AlterTable
ALTER TABLE `ReviewReply` ADD COLUMN `createdByAdminId` VARCHAR(30) NULL,
    ADD COLUMN `createdByEmail` VARCHAR(254) NULL,
    ADD COLUMN `publishedAt` DATETIME(3) NULL,
    ADD COLUMN `unpublishedAt` DATETIME(3) NULL,
    ADD COLUMN `updatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    ADD COLUMN `updatedByAdminId` VARCHAR(30) NULL,
    ADD COLUMN `updatedByEmail` VARCHAR(254) NULL;

-- CreateTable
CREATE TABLE `ReviewReplyHistory` (
    `id` VARCHAR(30) NOT NULL,
    `replyId` VARCHAR(30) NOT NULL,
    `action` VARCHAR(30) NOT NULL,
    `previousBody` TEXT NULL,
    `body` TEXT NOT NULL,
    `previousVisible` BOOLEAN NULL,
    `visible` BOOLEAN NOT NULL,
    `actorAdminId` VARCHAR(30) NULL,
    `actorEmail` VARCHAR(254) NULL,
    `changedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ReviewReplyHistory_replyId_changedAt_idx`(`replyId`, `changedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `AdminPreviewSnapshot_entityType_entityId_expiresAt_idx` ON `AdminPreviewSnapshot`(`entityType`, `entityId`, `expiresAt`);

-- CreateIndex
CREATE INDEX `Coupon_archivedAt_isDraft_isActive_idx` ON `Coupon`(`archivedAt`, `isDraft`, `isActive`);

-- CreateIndex
CREATE INDEX `CouponRedemption_couponId_status_customerEmailNormalized_idx` ON `CouponRedemption`(`couponId`, `status`, `customerEmailNormalized`);

-- CreateIndex
CREATE INDEX `CouponRedemption_couponId_status_customerMobileNormalized_idx` ON `CouponRedemption`(`couponId`, `status`, `customerMobileNormalized`);

-- CreateIndex
CREATE INDEX `ReviewModerationHistory_actorAdminId_changedAt_idx` ON `ReviewModerationHistory`(`actorAdminId`, `changedAt`);

-- AddForeignKey
ALTER TABLE `ReviewReplyHistory` ADD CONSTRAINT `ReviewReplyHistory_replyId_fkey` FOREIGN KEY (`replyId`) REFERENCES `ReviewReply`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddConstraints
ALTER TABLE `Coupon`
    ADD CONSTRAINT `Coupon_discountValue_positive` CHECK (`discountValue` > 0),
    ADD CONSTRAINT `Coupon_maxDiscountInr_positive` CHECK (`maxDiscountInr` IS NULL OR `maxDiscountInr` > 0),
    ADD CONSTRAINT `Coupon_minPurchaseInr_nonneg` CHECK (`minPurchaseInr` IS NULL OR `minPurchaseInr` >= 0),
    ADD CONSTRAINT `Coupon_usageLimit_positive` CHECK (`usageLimit` IS NULL OR `usageLimit` >= 1),
    ADD CONSTRAINT `Coupon_perCustomerUsageLimit_positive` CHECK (`perCustomerUsageLimit` IS NULL OR `perCustomerUsageLimit` >= 1),
    ADD CONSTRAINT `Coupon_usedCount_nonneg` CHECK (`usedCount` >= 0);
