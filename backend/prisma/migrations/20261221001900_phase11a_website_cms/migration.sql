-- AlterTable
ALTER TABLE `ProductMediaAsset` ADD COLUMN `caption` VARCHAR(250) NULL,
    ADD COLUMN `scope` ENUM('CATALOGUE', 'WEBSITE') NOT NULL DEFAULT 'CATALOGUE';

-- CreateTable
CREATE TABLE `CmsPage` (
    `id` VARCHAR(30) NOT NULL,
    `slug` VARCHAR(80) NOT NULL,
    `title` VARCHAR(160) NOT NULL,
    `draftVersion` INTEGER NOT NULL DEFAULT 1,
    `publishedVersion` INTEGER NOT NULL DEFAULT 0,
    `updatedByAdminId` VARCHAR(30) NULL,
    `updatedByEmail` VARCHAR(254) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `CmsPage_slug_key`(`slug`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CmsPageSection` (
    `id` VARCHAR(30) NOT NULL,
    `pageId` VARCHAR(30) NOT NULL,
    `sectionKey` VARCHAR(80) NOT NULL,
    `label` VARCHAR(120) NOT NULL,
    `displayOrder` INTEGER NOT NULL DEFAULT 0,
    `isVisible` BOOLEAN NOT NULL DEFAULT true,
    `draftJson` JSON NOT NULL,
    `publishedJson` JSON NULL,
    `updatedByAdminId` VARCHAR(30) NULL,
    `updatedByEmail` VARCHAR(254) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `CmsPageSection_pageId_displayOrder_idx`(`pageId`, `displayOrder`),
    UNIQUE INDEX `CmsPageSection_pageId_sectionKey_key`(`pageId`, `sectionKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CmsPageVersion` (
    `id` VARCHAR(30) NOT NULL,
    `pageId` VARCHAR(30) NOT NULL,
    `version` INTEGER NOT NULL,
    `status` ENUM('DRAFT', 'PUBLISHED', 'ARCHIVED') NOT NULL DEFAULT 'DRAFT',
    `snapshotJson` JSON NOT NULL,
    `note` VARCHAR(300) NULL,
    `createdByAdminId` VARCHAR(30) NULL,
    `createdByEmail` VARCHAR(254) NULL,
    `publishedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `CmsPageVersion_pageId_createdAt_idx`(`pageId`, `createdAt`),
    UNIQUE INDEX `CmsPageVersion_pageId_version_key`(`pageId`, `version`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CmsPreviewToken` (
    `id` VARCHAR(30) NOT NULL,
    `pageId` VARCHAR(30) NOT NULL,
    `tokenHash` CHAR(64) NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `revokedAt` DATETIME(3) NULL,
    `createdByAdminId` VARCHAR(30) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `CmsPreviewToken_tokenHash_key`(`tokenHash`),
    INDEX `CmsPreviewToken_pageId_expiresAt_idx`(`pageId`, `expiresAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `ProductMediaAsset_scope_isArchived_idx` ON `ProductMediaAsset`(`scope`, `isArchived`);

-- AddForeignKey
ALTER TABLE `CmsPageSection` ADD CONSTRAINT `CmsPageSection_pageId_fkey` FOREIGN KEY (`pageId`) REFERENCES `CmsPage`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CmsPageVersion` ADD CONSTRAINT `CmsPageVersion_pageId_fkey` FOREIGN KEY (`pageId`) REFERENCES `CmsPage`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CmsPreviewToken` ADD CONSTRAINT `CmsPreviewToken_pageId_fkey` FOREIGN KEY (`pageId`) REFERENCES `CmsPage`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
