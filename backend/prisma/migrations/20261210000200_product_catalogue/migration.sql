-- CreateTable
CREATE TABLE `Brand` (
    `id` VARCHAR(30) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `slug` VARCHAR(120) NOT NULL,
    `sourceKey` VARCHAR(120) NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Brand_slug_key`(`slug`),
    UNIQUE INDEX `Brand_sourceKey_key`(`sourceKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Category` (
    `id` VARCHAR(30) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `slug` VARCHAR(120) NOT NULL,
    `sourceKey` VARCHAR(120) NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `parentId` VARCHAR(30) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Category_slug_key`(`slug`),
    UNIQUE INDEX `Category_sourceKey_key`(`sourceKey`),
    INDEX `Category_parentId_isActive_idx`(`parentId`, `isActive`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Product` (
    `id` VARCHAR(30) NOT NULL,
    `sourceKey` VARCHAR(120) NULL,
    `sourceUrl` VARCHAR(512) NULL,
    `sourceName` VARCHAR(255) NULL,
    `sourceDescription` TEXT NULL,
    `name` VARCHAR(200) NOT NULL,
    `slug` VARCHAR(160) NOT NULL,
    `type` ENUM('SIMPLE', 'VARIABLE') NOT NULL,
    `brandId` VARCHAR(30) NOT NULL,
    `shortDescription` VARCHAR(500) NULL,
    `description` TEXT NULL,
    `ingredients` TEXT NULL,
    `usageInstructions` TEXT NULL,
    `storageInstructions` TEXT NULL,
    `packageInformation` VARCHAR(240) NULL,
    `hsnCode` VARCHAR(8) NULL,
    `gstRate` DECIMAL(5, 2) NULL,
    `isFeatured` BOOLEAN NOT NULL DEFAULT false,
    `publication` ENUM('DRAFT', 'PUBLISHED', 'ARCHIVED') NOT NULL DEFAULT 'DRAFT',
    `visibility` ENUM('VISIBLE', 'HIDDEN') NOT NULL DEFAULT 'HIDDEN',
    `purchaseEnabled` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Product_sourceKey_key`(`sourceKey`),
    UNIQUE INDEX `Product_slug_key`(`slug`),
    INDEX `Product_publication_visibility_createdAt_idx`(`publication`, `visibility`, `createdAt`),
    INDEX `Product_brandId_publication_visibility_idx`(`brandId`, `publication`, `visibility`),
    INDEX `Product_publication_visibility_isFeatured_idx`(`publication`, `visibility`, `isFeatured`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ProductCategory` (
    `productId` VARCHAR(30) NOT NULL,
    `categoryId` VARCHAR(30) NOT NULL,

    INDEX `ProductCategory_categoryId_productId_idx`(`categoryId`, `productId`),
    PRIMARY KEY (`productId`, `categoryId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ProductImage` (
    `id` VARCHAR(30) NOT NULL,
    `productId` VARCHAR(30) NOT NULL,
    `source` ENUM('WEBSITE_PUBLIC', 'LEGACY_HTTPS') NOT NULL,
    `storageKey` VARCHAR(1024) NOT NULL,
    `alt` VARCHAR(250) NOT NULL,
    `position` INTEGER NOT NULL,

    UNIQUE INDEX `ProductImage_productId_id_key`(`productId`, `id`),
    UNIQUE INDEX `ProductImage_productId_position_key`(`productId`, `position`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ProductVariant` (
    `id` VARCHAR(30) NOT NULL,
    `productId` VARCHAR(30) NOT NULL,
    `sku` VARCHAR(100) NOT NULL,
    `sourceKey` VARCHAR(120) NULL,
    `combinationKey` CHAR(64) NOT NULL,
    `regularPrice` DECIMAL(12, 2) NULL,
    `salePrice` DECIMAL(12, 2) NULL,
    `saleStartsAt` DATETIME(3) NULL,
    `saleEndsAt` DATETIME(3) NULL,
    `stockQuantity` INTEGER NULL,
    `lowStockThreshold` INTEGER NULL,
    `manageStock` BOOLEAN NOT NULL DEFAULT false,
    `allowBackorders` BOOLEAN NOT NULL DEFAULT false,
    `weightGrams` DECIMAL(10, 2) NULL,
    `lengthMm` DECIMAL(10, 2) NULL,
    `widthMm` DECIMAL(10, 2) NULL,
    `heightMm` DECIMAL(10, 2) NULL,
    `imageId` VARCHAR(30) NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ProductVariant_sku_key`(`sku`),
    UNIQUE INDEX `ProductVariant_sourceKey_key`(`sourceKey`),
    INDEX `ProductVariant_productId_isActive_idx`(`productId`, `isActive`),
    UNIQUE INDEX `ProductVariant_productId_id_key`(`productId`, `id`),
    UNIQUE INDEX `ProductVariant_productId_combinationKey_key`(`productId`, `combinationKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ProductAttribute` (
    `id` VARCHAR(30) NOT NULL,
    `productId` VARCHAR(30) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `key` VARCHAR(100) NOT NULL,
    `position` INTEGER NOT NULL DEFAULT 0,

    UNIQUE INDEX `ProductAttribute_id_productId_key`(`id`, `productId`),
    UNIQUE INDEX `ProductAttribute_productId_key_key`(`productId`, `key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AttributeValue` (
    `id` VARCHAR(30) NOT NULL,
    `attributeId` VARCHAR(30) NOT NULL,
    `productId` VARCHAR(30) NOT NULL,
    `label` VARCHAR(120) NOT NULL,
    `key` VARCHAR(100) NOT NULL,
    `position` INTEGER NOT NULL DEFAULT 0,

    UNIQUE INDEX `AttributeValue_productId_attributeId_id_key`(`productId`, `attributeId`, `id`),
    UNIQUE INDEX `AttributeValue_attributeId_key_key`(`attributeId`, `key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `VariantAttributeValue` (
    `productId` VARCHAR(30) NOT NULL,
    `variantId` VARCHAR(30) NOT NULL,
    `attributeId` VARCHAR(30) NOT NULL,
    `valueId` VARCHAR(30) NOT NULL,

    PRIMARY KEY (`variantId`, `attributeId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ProductSpecification` (
    `productId` VARCHAR(30) NOT NULL,
    `label` VARCHAR(120) NOT NULL,
    `value` VARCHAR(500) NOT NULL,
    `position` INTEGER NOT NULL DEFAULT 0,

    PRIMARY KEY (`productId`, `label`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ProductSeo` (
    `productId` VARCHAR(30) NOT NULL,
    `title` VARCHAR(180) NULL,
    `description` VARCHAR(320) NULL,
    `focusKeyword` VARCHAR(160) NULL,
    `canonicalUrl` VARCHAR(512) NULL,
    `openGraphTitle` VARCHAR(180) NULL,
    `openGraphDescription` VARCHAR(320) NULL,
    `openGraphImageId` VARCHAR(30) NULL,
    `indexable` BOOLEAN NOT NULL DEFAULT false,

    PRIMARY KEY (`productId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `InventoryMovement` (
    `id` VARCHAR(30) NOT NULL,
    `variantId` VARCHAR(30) NOT NULL,
    `type` ENUM('RECEIPT', 'SALE', 'RETURN', 'ADJUSTMENT', 'RESERVATION', 'RELEASE') NOT NULL,
    `quantityDelta` INTEGER NOT NULL,
    `quantityAfter` INTEGER NOT NULL,
    `reference` VARCHAR(120) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `InventoryMovement_variantId_createdAt_idx`(`variantId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `RelatedProduct` (
    `productId` VARCHAR(30) NOT NULL,
    `relatedProductId` VARCHAR(30) NOT NULL,
    `position` INTEGER NOT NULL DEFAULT 0,

    PRIMARY KEY (`productId`, `relatedProductId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ProductReview` (
    `id` VARCHAR(30) NOT NULL,
    `productId` VARCHAR(30) NOT NULL,
    `displayName` VARCHAR(160) NOT NULL,
    `email` VARCHAR(254) NULL,
    `rating` TINYINT UNSIGNED NOT NULL,
    `title` VARCHAR(200) NULL,
    `body` TEXT NOT NULL,
    `status` ENUM('PENDING', 'APPROVED', 'REJECTED', 'HIDDEN', 'SPAM') NOT NULL DEFAULT 'PENDING',
    `source` ENUM('WEBSITE', 'WOOCOMMERCE') NOT NULL DEFAULT 'WEBSITE',
    `legacyId` VARCHAR(100) NULL,
    `importFingerprint` CHAR(64) NULL,
    `originalPublishedAt` DATETIME(3) NULL,
    `approvedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `ProductReview_importFingerprint_key`(`importFingerprint`),
    INDEX `ProductReview_productId_status_originalPublishedAt_createdAt_idx`(`productId`, `status`, `originalPublishedAt`, `createdAt`),
    INDEX `ProductReview_productId_status_rating_idx`(`productId`, `status`, `rating`),
    UNIQUE INDEX `ProductReview_source_legacyId_key`(`source`, `legacyId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ReviewImage` (
    `id` VARCHAR(30) NOT NULL,
    `reviewId` VARCHAR(30) NOT NULL,
    `source` ENUM('WEBSITE_PUBLIC', 'LEGACY_HTTPS') NOT NULL,
    `storageKey` VARCHAR(1024) NOT NULL,
    `alt` VARCHAR(250) NOT NULL,
    `position` INTEGER NOT NULL,

    UNIQUE INDEX `ReviewImage_reviewId_position_key`(`reviewId`, `position`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ReviewReply` (
    `id` VARCHAR(30) NOT NULL,
    `reviewId` VARCHAR(30) NOT NULL,
    `authorName` VARCHAR(160) NOT NULL,
    `body` TEXT NOT NULL,
    `visible` BOOLEAN NOT NULL DEFAULT false,
    `originalPublishedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ReviewReply_reviewId_visible_idx`(`reviewId`, `visible`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ReviewModerationHistory` (
    `id` VARCHAR(30) NOT NULL,
    `reviewId` VARCHAR(30) NOT NULL,
    `previousStatus` ENUM('PENDING', 'APPROVED', 'REJECTED', 'HIDDEN', 'SPAM') NULL,
    `status` ENUM('PENDING', 'APPROVED', 'REJECTED', 'HIDDEN', 'SPAM') NOT NULL,
    `reason` VARCHAR(500) NULL,
    `changedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ReviewModerationHistory_reviewId_changedAt_idx`(`reviewId`, `changedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `Category` ADD CONSTRAINT `Category_parentId_fkey` FOREIGN KEY (`parentId`) REFERENCES `Category`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Product` ADD CONSTRAINT `Product_brandId_fkey` FOREIGN KEY (`brandId`) REFERENCES `Brand`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ProductCategory` ADD CONSTRAINT `ProductCategory_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `Product`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ProductCategory` ADD CONSTRAINT `ProductCategory_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `Category`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ProductImage` ADD CONSTRAINT `ProductImage_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `Product`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ProductVariant` ADD CONSTRAINT `ProductVariant_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `Product`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ProductVariant` ADD CONSTRAINT `ProductVariant_productId_imageId_fkey` FOREIGN KEY (`productId`, `imageId`) REFERENCES `ProductImage`(`productId`, `id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ProductAttribute` ADD CONSTRAINT `ProductAttribute_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `Product`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AttributeValue` ADD CONSTRAINT `AttributeValue_attributeId_productId_fkey` FOREIGN KEY (`attributeId`, `productId`) REFERENCES `ProductAttribute`(`id`, `productId`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `VariantAttributeValue` ADD CONSTRAINT `VariantAttributeValue_productId_variantId_fkey` FOREIGN KEY (`productId`, `variantId`) REFERENCES `ProductVariant`(`productId`, `id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `VariantAttributeValue` ADD CONSTRAINT `VariantAttributeValue_productId_attributeId_valueId_fkey` FOREIGN KEY (`productId`, `attributeId`, `valueId`) REFERENCES `AttributeValue`(`productId`, `attributeId`, `id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ProductSpecification` ADD CONSTRAINT `ProductSpecification_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `Product`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ProductSeo` ADD CONSTRAINT `ProductSeo_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `Product`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ProductSeo` ADD CONSTRAINT `ProductSeo_productId_openGraphImageId_fkey` FOREIGN KEY (`productId`, `openGraphImageId`) REFERENCES `ProductImage`(`productId`, `id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `InventoryMovement` ADD CONSTRAINT `InventoryMovement_variantId_fkey` FOREIGN KEY (`variantId`) REFERENCES `ProductVariant`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `RelatedProduct` ADD CONSTRAINT `RelatedProduct_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `Product`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `RelatedProduct` ADD CONSTRAINT `RelatedProduct_relatedProductId_fkey` FOREIGN KEY (`relatedProductId`) REFERENCES `Product`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ProductReview` ADD CONSTRAINT `ProductReview_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `Product`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ReviewImage` ADD CONSTRAINT `ReviewImage_reviewId_fkey` FOREIGN KEY (`reviewId`) REFERENCES `ProductReview`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ReviewReply` ADD CONSTRAINT `ReviewReply_reviewId_fkey` FOREIGN KEY (`reviewId`) REFERENCES `ProductReview`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ReviewModerationHistory` ADD CONSTRAINT `ReviewModerationHistory_reviewId_fkey` FOREIGN KEY (`reviewId`) REFERENCES `ProductReview`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- MySQL checks for domain values not represented declaratively by Prisma.
ALTER TABLE `Product` ADD CONSTRAINT `Product_gst_range` CHECK (`gstRate` BETWEEN 0 AND 100);
ALTER TABLE `ProductVariant` ADD CONSTRAINT `ProductVariant_prices_valid` CHECK (
    (`regularPrice` IS NULL OR `regularPrice` > 0) AND
    (`salePrice` IS NULL OR (`regularPrice` IS NOT NULL AND `salePrice` > 0 AND `salePrice` < `regularPrice`))
), ADD CONSTRAINT `ProductVariant_sale_window_valid` CHECK (`saleStartsAt` < `saleEndsAt`),
ADD CONSTRAINT `ProductVariant_stock_valid` CHECK ((`stockQuantity` IS NULL OR `stockQuantity` >= 0) AND (`lowStockThreshold` IS NULL OR `lowStockThreshold` >= 0)),
ADD CONSTRAINT `ProductVariant_package_valid` CHECK (
    (`weightGrams` IS NULL OR `weightGrams` > 0) AND (`lengthMm` IS NULL OR `lengthMm` > 0) AND
    (`widthMm` IS NULL OR `widthMm` > 0) AND (`heightMm` IS NULL OR `heightMm` > 0)
);
ALTER TABLE `InventoryMovement` ADD CONSTRAINT `InventoryMovement_quantity_valid` CHECK (`quantityAfter` >= 0 AND `quantityDelta` <> 0);
ALTER TABLE `ProductReview` ADD CONSTRAINT `ProductReview_rating_range` CHECK (`rating` BETWEEN 1 AND 5);
