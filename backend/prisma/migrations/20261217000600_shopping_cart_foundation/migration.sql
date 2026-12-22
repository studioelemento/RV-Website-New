-- CreateTable
CREATE TABLE `Cart` (
    `id` VARCHAR(30) NOT NULL,
    `sessionTokenHash` CHAR(64) NOT NULL,
    `status` ENUM('ACTIVE', 'EXPIRED', 'CONVERTED', 'ABANDONED') NOT NULL DEFAULT 'ACTIVE',
    `expiresAt` DATETIME(3) NOT NULL,
    `convertedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Cart_sessionTokenHash_key`(`sessionTokenHash`),
    INDEX `Cart_status_expiresAt_idx`(`status`, `expiresAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CartItem` (
    `id` VARCHAR(30) NOT NULL,
    `cartId` VARCHAR(30) NOT NULL,
    `variantId` VARCHAR(30) NOT NULL,
    `quantity` INTEGER NOT NULL,
    `observedUnitPrice` DECIMAL(12, 2) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `CartItem_variantId_idx`(`variantId`),
    UNIQUE INDEX `CartItem_cartId_variantId_key`(`cartId`, `variantId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CartActionKey` (
    `id` VARCHAR(30) NOT NULL,
    `cartId` VARCHAR(30) NOT NULL,
    `actionKey` CHAR(36) NOT NULL,
    `payloadHash` CHAR(64) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `CartActionKey_cartId_actionKey_key`(`cartId`, `actionKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `DirectPurchaseIntent` (
    `id` VARCHAR(30) NOT NULL,
    `tokenHash` CHAR(64) NOT NULL,
    `actionKey` CHAR(36) NULL,
    `variantId` VARCHAR(30) NOT NULL,
    `quantity` INTEGER NOT NULL,
    `observedUnitPrice` DECIMAL(12, 2) NULL,
    `status` ENUM('ACTIVE', 'EXPIRED', 'CONVERTED', 'CANCELLED') NOT NULL DEFAULT 'ACTIVE',
    `expiresAt` DATETIME(3) NOT NULL,
    `convertedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `DirectPurchaseIntent_tokenHash_key`(`tokenHash`),
    UNIQUE INDEX `DirectPurchaseIntent_actionKey_key`(`actionKey`),
    INDEX `DirectPurchaseIntent_status_expiresAt_idx`(`status`, `expiresAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `CartItem` ADD CONSTRAINT `CartItem_cartId_fkey` FOREIGN KEY (`cartId`) REFERENCES `Cart`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CartItem` ADD CONSTRAINT `CartItem_variantId_fkey` FOREIGN KEY (`variantId`) REFERENCES `ProductVariant`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CartActionKey` ADD CONSTRAINT `CartActionKey_cartId_fkey` FOREIGN KEY (`cartId`) REFERENCES `Cart`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `DirectPurchaseIntent` ADD CONSTRAINT `DirectPurchaseIntent_variantId_fkey` FOREIGN KEY (`variantId`) REFERENCES `ProductVariant`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- Domain constraints for non-positive quantities and valid observed prices.
ALTER TABLE `CartItem` ADD CONSTRAINT `CartItem_quantity_positive` CHECK (`quantity` >= 1),
ADD CONSTRAINT `CartItem_observed_price_valid` CHECK (`observedUnitPrice` IS NULL OR `observedUnitPrice` > 0);

ALTER TABLE `DirectPurchaseIntent` ADD CONSTRAINT `DirectPurchaseIntent_quantity_positive` CHECK (`quantity` >= 1),
ADD CONSTRAINT `DirectPurchaseIntent_observed_price_valid` CHECK (`observedUnitPrice` IS NULL OR `observedUnitPrice` > 0);
