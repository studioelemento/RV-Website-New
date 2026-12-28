-- Only adds a receipt table; no catalogue/review data is changed by this migration.
CREATE TABLE `DataInitialization` (
    `key` VARCHAR(100) NOT NULL,
    `snapshotSha256` CHAR(64) NOT NULL,
    `productCount` INTEGER NOT NULL,
    `reviewCount` INTEGER NOT NULL,
    `completedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`key`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
