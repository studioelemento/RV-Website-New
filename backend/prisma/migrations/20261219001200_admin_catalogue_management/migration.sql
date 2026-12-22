-- AlterTable
ALTER TABLE `ArticleAuthor` MODIFY `avatarSource` ENUM('WEBSITE_PUBLIC', 'LEGACY_HTTPS', 'BACKEND_MEDIA') NULL;

-- AlterTable
ALTER TABLE `ArticleMedia` MODIFY `source` ENUM('WEBSITE_PUBLIC', 'LEGACY_HTTPS', 'BACKEND_MEDIA') NOT NULL;

-- AlterTable
ALTER TABLE `Brand` ADD COLUMN `description` TEXT NULL,
    ADD COLUMN `logoAlt` VARCHAR(250) NULL,
    ADD COLUMN `logoKey` VARCHAR(1024) NULL,
    ADD COLUMN `logoSource` ENUM('WEBSITE_PUBLIC', 'LEGACY_HTTPS', 'BACKEND_MEDIA') NULL;

-- AlterTable
ALTER TABLE `Category` ADD COLUMN `description` TEXT NULL,
    ADD COLUMN `displayOrder` INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE `InventoryMovement` ADD COLUMN `actorAdminId` VARCHAR(30) NULL,
    ADD COLUMN `actorEmail` VARCHAR(254) NULL,
    ADD COLUMN `notes` VARCHAR(500) NULL,
    ADD COLUMN `reason` VARCHAR(80) NULL;

-- AlterTable
ALTER TABLE `Product` ADD COLUMN `featuredOrder` INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE `ProductImage` MODIFY `source` ENUM('WEBSITE_PUBLIC', 'LEGACY_HTTPS', 'BACKEND_MEDIA') NOT NULL;

-- AlterTable
ALTER TABLE `ProductSupportingContent` MODIFY `imageSource` ENUM('WEBSITE_PUBLIC', 'LEGACY_HTTPS', 'BACKEND_MEDIA') NULL;

-- AlterTable
ALTER TABLE `ProductVariant` ADD COLUMN `maxOrderQuantity` INTEGER NULL;

-- AlterTable
ALTER TABLE `ReviewImage` MODIFY `source` ENUM('WEBSITE_PUBLIC', 'LEGACY_HTTPS', 'BACKEND_MEDIA') NOT NULL;

-- CreateTable
CREATE TABLE `ProductSlugHistory` (
    `id` VARCHAR(30) NOT NULL,
    `productId` VARCHAR(30) NOT NULL,
    `oldSlug` VARCHAR(160) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `ProductSlugHistory_oldSlug_key`(`oldSlug`),
    INDEX `ProductSlugHistory_productId_createdAt_idx`(`productId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CatalogueAttribute` (
    `id` VARCHAR(30) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `slug` VARCHAR(100) NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `displayOrder` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `CatalogueAttribute_slug_key`(`slug`),
    INDEX `CatalogueAttribute_isActive_displayOrder_idx`(`isActive`, `displayOrder`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CatalogueAttributeValue` (
    `id` VARCHAR(30) NOT NULL,
    `attributeId` VARCHAR(30) NOT NULL,
    `label` VARCHAR(120) NOT NULL,
    `slug` VARCHAR(100) NOT NULL,
    `position` INTEGER NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `CatalogueAttributeValue_attributeId_isActive_position_idx`(`attributeId`, `isActive`, `position`),
    UNIQUE INDEX `CatalogueAttributeValue_attributeId_slug_key`(`attributeId`, `slug`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ProductMediaAsset` (
    `id` VARCHAR(30) NOT NULL,
    `source` ENUM('WEBSITE_PUBLIC', 'LEGACY_HTTPS', 'BACKEND_MEDIA') NOT NULL,
    `storageKey` VARCHAR(500) NOT NULL,
    `sha256` CHAR(64) NOT NULL,
    `originalFilename` VARCHAR(255) NOT NULL,
    `mimeType` VARCHAR(64) NOT NULL,
    `sizeBytes` INTEGER NOT NULL,
    `width` INTEGER NULL,
    `height` INTEGER NULL,
    `alt` VARCHAR(250) NOT NULL,
    `uploadedByAdminId` VARCHAR(30) NULL,
    `isArchived` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ProductMediaAsset_storageKey_key`(`storageKey`),
    UNIQUE INDEX `ProductMediaAsset_sha256_key`(`sha256`),
    INDEX `ProductMediaAsset_isArchived_createdAt_idx`(`isArchived`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AdminPreviewSnapshot` (
    `id` VARCHAR(30) NOT NULL,
    `tokenHash` CHAR(64) NOT NULL,
    `entityType` VARCHAR(40) NOT NULL,
    `entityId` VARCHAR(30) NULL,
    `payloadJson` LONGTEXT NOT NULL,
    `createdByAdminId` VARCHAR(30) NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `AdminPreviewSnapshot_tokenHash_key`(`tokenHash`),
    INDEX `AdminPreviewSnapshot_expiresAt_idx`(`expiresAt`),
    INDEX `AdminPreviewSnapshot_entityType_entityId_idx`(`entityType`, `entityId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `Category_isActive_displayOrder_idx` ON `Category`(`isActive`, `displayOrder`);

-- CreateIndex
CREATE INDEX `InventoryMovement_createdAt_idx` ON `InventoryMovement`(`createdAt`);

-- CreateIndex
CREATE INDEX `Product_featuredOrder_idx` ON `Product`(`featuredOrder`);

-- AddForeignKey
ALTER TABLE `ProductSlugHistory` ADD CONSTRAINT `ProductSlugHistory_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `Product`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CatalogueAttributeValue` ADD CONSTRAINT `CatalogueAttributeValue_attributeId_fkey` FOREIGN KEY (`attributeId`) REFERENCES `CatalogueAttribute`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- CheckConstraints
ALTER TABLE `Category` ADD CONSTRAINT `Category_displayOrder_check` CHECK (`displayOrder` >= 0);
ALTER TABLE `Product` ADD CONSTRAINT `Product_featuredOrder_check` CHECK (`featuredOrder` >= 0);
ALTER TABLE `ProductVariant` ADD CONSTRAINT `ProductVariant_maxOrderQuantity_check` CHECK (`maxOrderQuantity` IS NULL OR `maxOrderQuantity` >= 1);
ALTER TABLE `ProductMediaAsset` ADD CONSTRAINT `ProductMediaAsset_sizeBytes_check` CHECK (`sizeBytes` > 0);
