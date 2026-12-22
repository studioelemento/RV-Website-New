-- CreateTable
CREATE TABLE `ProductSupportingContent` (
    `productId` VARCHAR(30) NOT NULL,
    `enabled` BOOLEAN NOT NULL DEFAULT false,
    `imageId` VARCHAR(30) NULL,
    `imageSource` ENUM('WEBSITE_PUBLIC', 'LEGACY_HTTPS') NULL,
    `imageKey` VARCHAR(1024) NULL,
    `imageAlt` VARCHAR(250) NULL,
    `heading` VARCHAR(200) NULL,
    `description` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`productId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `ProductSupportingContent` ADD CONSTRAINT `ProductSupportingContent_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `Product`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ProductSupportingContent` ADD CONSTRAINT `ProductSupportingContent_productId_imageId_fkey` FOREIGN KEY (`productId`, `imageId`) REFERENCES `ProductImage`(`productId`, `id`) ON DELETE RESTRICT ON UPDATE CASCADE;
