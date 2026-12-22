-- AlterTable
ALTER TABLE `CheckoutDraft` ADD COLUMN `appliedCouponCode` VARCHAR(40) NULL;

-- CreateTable
CREATE TABLE `ShippingWeightSlab` (
    `id` VARCHAR(30) NOT NULL,
    `label` VARCHAR(120) NULL,
    `minWeightGrams` INTEGER NOT NULL,
    `maxWeightGrams` INTEGER NOT NULL,
    `chargeInr` DECIMAL(12, 2) NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT false,
    `isPreviewFixture` BOOLEAN NOT NULL DEFAULT false,
    `version` INTEGER NOT NULL DEFAULT 1,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `ShippingWeightSlab_isActive_isPreviewFixture_minWeightGrams__idx`(`isActive`, `isPreviewFixture`, `minWeightGrams`, `maxWeightGrams`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Coupon` (
    `id` VARCHAR(30) NOT NULL,
    `code` VARCHAR(40) NOT NULL,
    `description` VARCHAR(240) NULL,
    `discountType` ENUM('FIXED', 'PERCENTAGE') NOT NULL,
    `discountValue` DECIMAL(12, 2) NOT NULL,
    `maxDiscountInr` DECIMAL(12, 2) NULL,
    `minPurchaseInr` DECIMAL(12, 2) NULL,
    `usageLimit` INTEGER NULL,
    `usedCount` INTEGER NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT false,
    `isPreviewFixture` BOOLEAN NOT NULL DEFAULT false,
    `startsAt` DATETIME(3) NULL,
    `endsAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Coupon_code_key`(`code`),
    INDEX `Coupon_isActive_isPreviewFixture_startsAt_endsAt_idx`(`isActive`, `isPreviewFixture`, `startsAt`, `endsAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CouponProduct` (
    `couponId` VARCHAR(30) NOT NULL,
    `productId` VARCHAR(30) NOT NULL,

    INDEX `CouponProduct_productId_idx`(`productId`),
    PRIMARY KEY (`couponId`, `productId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CouponCategory` (
    `couponId` VARCHAR(30) NOT NULL,
    `categoryId` VARCHAR(30) NOT NULL,

    INDEX `CouponCategory_categoryId_idx`(`categoryId`),
    PRIMARY KEY (`couponId`, `categoryId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Order` (
    `id` VARCHAR(30) NOT NULL,
    `orderReference` VARCHAR(32) NOT NULL,
    `guestAccessTokenHash` CHAR(64) NOT NULL,
    `idempotencyKey` CHAR(36) NULL,
    `source` ENUM('CART', 'BUY_NOW') NOT NULL,
    `cartId` VARCHAR(30) NULL,
    `directPurchaseIntentId` VARCHAR(30) NULL,
    `checkoutDraftId` VARCHAR(30) NULL,
    `isPreviewFixtureOrder` BOOLEAN NOT NULL DEFAULT false,
    `customerName` VARCHAR(120) NOT NULL,
    `customerEmail` VARCHAR(254) NOT NULL,
    `customerMobile` VARCHAR(20) NOT NULL,
    `gstInvoiceRequested` BOOLEAN NOT NULL DEFAULT false,
    `businessLegalName` VARCHAR(160) NULL,
    `gstin` VARCHAR(15) NULL,
    `termsAndPrivacyAcknowledgedAt` DATETIME(3) NOT NULL,
    `termsVersion` VARCHAR(40) NOT NULL,
    `privacyPolicyVersion` VARCHAR(40) NOT NULL,
    `currency` CHAR(3) NOT NULL DEFAULT 'INR',
    `productSubtotalInr` DECIMAL(12, 2) NOT NULL,
    `includedSaleSavingsInr` DECIMAL(12, 2) NOT NULL,
    `couponCode` VARCHAR(40) NULL,
    `couponDiscountInr` DECIMAL(12, 2) NOT NULL,
    `discountedProductTotalInr` DECIMAL(12, 2) NOT NULL,
    `productTaxableAmountInr` DECIMAL(12, 2) NOT NULL,
    `productTaxAmountInr` DECIMAL(12, 2) NOT NULL,
    `taxSupplyType` ENUM('INTRA_STATE', 'INTER_STATE', 'UNCONFIGURED') NOT NULL,
    `cgstAmountInr` DECIMAL(12, 2) NOT NULL,
    `sgstAmountInr` DECIMAL(12, 2) NOT NULL,
    `utgstAmountInr` DECIMAL(12, 2) NOT NULL,
    `igstAmountInr` DECIMAL(12, 2) NOT NULL,
    `supplierStateCode` VARCHAR(10) NULL,
    `placeOfSupplyStateCode` VARCHAR(10) NOT NULL,
    `totalShippingWeightGrams` DECIMAL(12, 2) NOT NULL,
    `shippingSlabId` VARCHAR(30) NULL,
    `shippingSlabMinGrams` INTEGER NOT NULL,
    `shippingSlabMaxGrams` INTEGER NOT NULL,
    `shippingSlabVersion` INTEGER NOT NULL,
    `shippingChargeInr` DECIMAL(12, 2) NOT NULL,
    `finalPayableAmountInr` DECIMAL(12, 2) NOT NULL,
    `quoteRevision` CHAR(64) NOT NULL,
    `orderStatus` ENUM('PENDING_PAYMENT', 'CONFIRMED', 'PROCESSING', 'PACKED', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED', 'RETURNED', 'EXPIRED') NOT NULL DEFAULT 'PENDING_PAYMENT',
    `paymentStatus` ENUM('PENDING', 'PROCESSING', 'PAID', 'FAILED', 'PARTIALLY_REFUNDED', 'REFUNDED', 'EXPIRED') NOT NULL DEFAULT 'PENDING',
    `reservationExpiresAt` DATETIME(3) NOT NULL,
    `confirmedAt` DATETIME(3) NULL,
    `paidAt` DATETIME(3) NULL,
    `cancelledAt` DATETIME(3) NULL,
    `expiredAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Order_orderReference_key`(`orderReference`),
    UNIQUE INDEX `Order_guestAccessTokenHash_key`(`guestAccessTokenHash`),
    UNIQUE INDEX `Order_idempotencyKey_key`(`idempotencyKey`),
    INDEX `Order_orderStatus_createdAt_idx`(`orderStatus`, `createdAt`),
    INDEX `Order_paymentStatus_reservationExpiresAt_idx`(`paymentStatus`, `reservationExpiresAt`),
    INDEX `Order_cartId_idx`(`cartId`),
    INDEX `Order_directPurchaseIntentId_idx`(`directPurchaseIntentId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `OrderAddress` (
    `id` VARCHAR(30) NOT NULL,
    `orderId` VARCHAR(30) NOT NULL,
    `type` ENUM('DELIVERY', 'BILLING') NOT NULL,
    `recipientName` VARCHAR(120) NOT NULL,
    `country` CHAR(2) NOT NULL DEFAULT 'IN',
    `addressLine1` VARCHAR(240) NOT NULL,
    `locality` VARCHAR(160) NULL,
    `landmark` VARCHAR(160) NULL,
    `postalCode` VARCHAR(10) NOT NULL,
    `city` VARCHAR(120) NOT NULL,
    `stateCode` VARCHAR(10) NOT NULL,
    `stateName` VARCHAR(80) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `OrderAddress_orderId_type_key`(`orderId`, `type`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `OrderItem` (
    `id` VARCHAR(30) NOT NULL,
    `orderId` VARCHAR(30) NOT NULL,
    `variantId` VARCHAR(30) NOT NULL,
    `productName` VARCHAR(200) NOT NULL,
    `brandName` VARCHAR(120) NULL,
    `productSlug` VARCHAR(160) NOT NULL,
    `sku` VARCHAR(100) NOT NULL,
    `variationSummary` VARCHAR(240) NULL,
    `packageInformation` VARCHAR(240) NULL,
    `quantity` INTEGER NOT NULL,
    `hsnCode` VARCHAR(8) NOT NULL,
    `gstRate` DECIMAL(5, 2) NOT NULL,
    `unitRegularPriceInr` DECIMAL(12, 2) NOT NULL,
    `unitEffectivePriceInr` DECIMAL(12, 2) NOT NULL,
    `lineGrossAmountInr` DECIMAL(12, 2) NOT NULL,
    `couponDiscountAllocatedInr` DECIMAL(12, 2) NOT NULL,
    `lineDiscountedGrossInr` DECIMAL(12, 2) NOT NULL,
    `taxableAmountInr` DECIMAL(12, 2) NOT NULL,
    `gstAmountInr` DECIMAL(12, 2) NOT NULL,
    `cgstAmountInr` DECIMAL(12, 2) NOT NULL,
    `sgstAmountInr` DECIMAL(12, 2) NOT NULL,
    `utgstAmountInr` DECIMAL(12, 2) NOT NULL,
    `igstAmountInr` DECIMAL(12, 2) NOT NULL,
    `unitShippingWeightGrams` DECIMAL(10, 2) NOT NULL,
    `lineShippingWeightGrams` DECIMAL(12, 2) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `OrderItem_orderId_idx`(`orderId`),
    INDEX `OrderItem_variantId_idx`(`variantId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `OrderStatusHistory` (
    `id` VARCHAR(30) NOT NULL,
    `orderId` VARCHAR(30) NOT NULL,
    `previousOrderStatus` ENUM('PENDING_PAYMENT', 'CONFIRMED', 'PROCESSING', 'PACKED', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED', 'RETURNED', 'EXPIRED') NULL,
    `orderStatus` ENUM('PENDING_PAYMENT', 'CONFIRMED', 'PROCESSING', 'PACKED', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED', 'RETURNED', 'EXPIRED') NOT NULL,
    `previousPaymentStatus` ENUM('PENDING', 'PROCESSING', 'PAID', 'FAILED', 'PARTIALLY_REFUNDED', 'REFUNDED', 'EXPIRED') NULL,
    `paymentStatus` ENUM('PENDING', 'PROCESSING', 'PAID', 'FAILED', 'PARTIALLY_REFUNDED', 'REFUNDED', 'EXPIRED') NOT NULL,
    `actorType` VARCHAR(30) NOT NULL,
    `reason` VARCHAR(500) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `OrderStatusHistory_orderId_createdAt_idx`(`orderId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PaymentAttempt` (
    `id` VARCHAR(30) NOT NULL,
    `orderId` VARCHAR(30) NOT NULL,
    `gateway` ENUM('RAZORPAY') NOT NULL DEFAULT 'RAZORPAY',
    `status` ENUM('PENDING', 'PROCESSING', 'PAID', 'FAILED', 'PARTIALLY_REFUNDED', 'REFUNDED', 'EXPIRED') NOT NULL DEFAULT 'PENDING',
    `amountInr` DECIMAL(12, 2) NOT NULL,
    `currency` CHAR(3) NOT NULL DEFAULT 'INR',
    `idempotencyKey` CHAR(36) NULL,
    `gatewayOrderId` VARCHAR(100) NULL,
    `gatewayPaymentId` VARCHAR(100) NULL,
    `failureReason` VARCHAR(500) NULL,
    `stockDeductedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `PaymentAttempt_idempotencyKey_key`(`idempotencyKey`),
    UNIQUE INDEX `PaymentAttempt_gatewayOrderId_key`(`gatewayOrderId`),
    UNIQUE INDEX `PaymentAttempt_gatewayPaymentId_key`(`gatewayPaymentId`),
    INDEX `PaymentAttempt_orderId_createdAt_idx`(`orderId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `InventoryReservation` (
    `id` VARCHAR(30) NOT NULL,
    `orderId` VARCHAR(30) NOT NULL,
    `orderItemId` VARCHAR(30) NOT NULL,
    `variantId` VARCHAR(30) NOT NULL,
    `quantity` INTEGER NOT NULL,
    `status` ENUM('ACTIVE', 'CONSUMED', 'RELEASED', 'EXPIRED') NOT NULL DEFAULT 'ACTIVE',
    `expiresAt` DATETIME(3) NOT NULL,
    `consumedAt` DATETIME(3) NULL,
    `releasedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `InventoryReservation_orderItemId_key`(`orderItemId`),
    INDEX `InventoryReservation_variantId_status_expiresAt_idx`(`variantId`, `status`, `expiresAt`),
    INDEX `InventoryReservation_orderId_status_idx`(`orderId`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CouponRedemption` (
    `id` VARCHAR(30) NOT NULL,
    `couponId` VARCHAR(30) NOT NULL,
    `orderId` VARCHAR(30) NOT NULL,
    `status` ENUM('APPLIED', 'REDEEMED', 'RELEASED') NOT NULL DEFAULT 'APPLIED',
    `discountAmountInr` DECIMAL(12, 2) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `CouponRedemption_orderId_key`(`orderId`),
    INDEX `CouponRedemption_couponId_status_idx`(`couponId`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CancellationRequest` (
    `id` VARCHAR(30) NOT NULL,
    `orderId` VARCHAR(30) NOT NULL,
    `status` ENUM('PENDING_REVIEW', 'APPROVED', 'REJECTED', 'WITHDRAWN') NOT NULL DEFAULT 'PENDING_REVIEW',
    `reason` VARCHAR(500) NOT NULL,
    `adminDecisionNote` VARCHAR(500) NULL,
    `requestedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `reviewedAt` DATETIME(3) NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `CancellationRequest_orderId_status_requestedAt_idx`(`orderId`, `status`, `requestedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `CouponProduct` ADD CONSTRAINT `CouponProduct_couponId_fkey` FOREIGN KEY (`couponId`) REFERENCES `Coupon`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CouponProduct` ADD CONSTRAINT `CouponProduct_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `Product`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CouponCategory` ADD CONSTRAINT `CouponCategory_couponId_fkey` FOREIGN KEY (`couponId`) REFERENCES `Coupon`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CouponCategory` ADD CONSTRAINT `CouponCategory_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `Category`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Order` ADD CONSTRAINT `Order_shippingSlabId_fkey` FOREIGN KEY (`shippingSlabId`) REFERENCES `ShippingWeightSlab`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `OrderAddress` ADD CONSTRAINT `OrderAddress_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `Order`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `OrderItem` ADD CONSTRAINT `OrderItem_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `Order`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `OrderItem` ADD CONSTRAINT `OrderItem_variantId_fkey` FOREIGN KEY (`variantId`) REFERENCES `ProductVariant`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `OrderStatusHistory` ADD CONSTRAINT `OrderStatusHistory_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `Order`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PaymentAttempt` ADD CONSTRAINT `PaymentAttempt_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `Order`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `InventoryReservation` ADD CONSTRAINT `InventoryReservation_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `Order`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `InventoryReservation` ADD CONSTRAINT `InventoryReservation_orderItemId_fkey` FOREIGN KEY (`orderItemId`) REFERENCES `OrderItem`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `InventoryReservation` ADD CONSTRAINT `InventoryReservation_variantId_fkey` FOREIGN KEY (`variantId`) REFERENCES `ProductVariant`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CouponRedemption` ADD CONSTRAINT `CouponRedemption_couponId_fkey` FOREIGN KEY (`couponId`) REFERENCES `Coupon`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CouponRedemption` ADD CONSTRAINT `CouponRedemption_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `Order`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CancellationRequest` ADD CONSTRAINT `CancellationRequest_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `Order`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- Domain constraints for shipping weight slabs, coupons, orders, and inventory reservations.
ALTER TABLE `ShippingWeightSlab`
  ADD CONSTRAINT `ShippingWeightSlab_min_non_negative` CHECK (`minWeightGrams` >= 0),
  ADD CONSTRAINT `ShippingWeightSlab_max_ge_min` CHECK (`maxWeightGrams` >= `minWeightGrams`),
  ADD CONSTRAINT `ShippingWeightSlab_charge_non_negative` CHECK (`chargeInr` >= 0),
  ADD CONSTRAINT `ShippingWeightSlab_version_positive` CHECK (`version` >= 1);

ALTER TABLE `Coupon`
  ADD CONSTRAINT `Coupon_discount_positive` CHECK (`discountValue` > 0),
  ADD CONSTRAINT `Coupon_percentage_cap` CHECK (`discountType` <> 'PERCENTAGE' OR `discountValue` <= 100),
  ADD CONSTRAINT `Coupon_max_discount_valid` CHECK (`maxDiscountInr` IS NULL OR `maxDiscountInr` > 0),
  ADD CONSTRAINT `Coupon_min_purchase_valid` CHECK (`minPurchaseInr` IS NULL OR `minPurchaseInr` >= 0),
  ADD CONSTRAINT `Coupon_usage_limit_valid` CHECK (`usageLimit` IS NULL OR `usageLimit` >= 1),
  ADD CONSTRAINT `Coupon_used_count_non_negative` CHECK (`usedCount` >= 0);

ALTER TABLE `Order`
  ADD CONSTRAINT `Order_product_subtotal_positive` CHECK (`productSubtotalInr` > 0),
  ADD CONSTRAINT `Order_coupon_discount_valid` CHECK (`couponDiscountInr` >= 0 AND `couponDiscountInr` <= `productSubtotalInr`),
  ADD CONSTRAINT `Order_shipping_charge_non_negative` CHECK (`shippingChargeInr` >= 0),
  ADD CONSTRAINT `Order_shipping_bounds_valid` CHECK (`shippingSlabMinGrams` >= 0 AND `shippingSlabMaxGrams` >= `shippingSlabMinGrams`),
  ADD CONSTRAINT `Order_shipping_weight_non_negative` CHECK (`totalShippingWeightGrams` >= 0),
  ADD CONSTRAINT `Order_final_payable_non_negative` CHECK (`finalPayableAmountInr` >= 0);

ALTER TABLE `OrderItem`
  ADD CONSTRAINT `OrderItem_quantity_positive` CHECK (`quantity` >= 1),
  ADD CONSTRAINT `OrderItem_gst_rate_range` CHECK (`gstRate` >= 0 AND `gstRate` <= 100),
  ADD CONSTRAINT `OrderItem_prices_valid` CHECK (`unitRegularPriceInr` >= 0 AND `unitEffectivePriceInr` > 0 AND `lineGrossAmountInr` > 0),
  ADD CONSTRAINT `OrderItem_weight_positive` CHECK (`unitShippingWeightGrams` > 0 AND `lineShippingWeightGrams` > 0);

ALTER TABLE `PaymentAttempt`
  ADD CONSTRAINT `PaymentAttempt_amount_non_negative` CHECK (`amountInr` >= 0);

ALTER TABLE `InventoryReservation`
  ADD CONSTRAINT `InventoryReservation_quantity_positive` CHECK (`quantity` >= 1);

ALTER TABLE `CouponRedemption`
  ADD CONSTRAINT `CouponRedemption_discount_non_negative` CHECK (`discountAmountInr` >= 0);
