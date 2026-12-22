-- CreateTable
CREATE TABLE `ArticleCategory` (
    `id` VARCHAR(30) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `slug` VARCHAR(120) NOT NULL,
    `description` TEXT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `isPreviewFixture` BOOLEAN NOT NULL DEFAULT false,
    `displayOrder` INTEGER NOT NULL DEFAULT 0,
    `seoTitle` VARCHAR(160) NULL,
    `seoDescription` VARCHAR(320) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ArticleCategory_slug_key`(`slug`),
    INDEX `ArticleCategory_isActive_isPreviewFixture_displayOrder_idx`(`isActive`, `isPreviewFixture`, `displayOrder`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ArticleTag` (
    `id` VARCHAR(30) NOT NULL,
    `name` VARCHAR(80) NOT NULL,
    `slug` VARCHAR(80) NOT NULL,
    `isPreviewFixture` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ArticleTag_slug_key`(`slug`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ArticleAuthor` (
    `id` VARCHAR(30) NOT NULL,
    `displayName` VARCHAR(120) NOT NULL,
    `slug` VARCHAR(120) NOT NULL,
    `designation` VARCHAR(120) NULL,
    `bio` TEXT NULL,
    `avatarSource` ENUM('WEBSITE_PUBLIC', 'LEGACY_HTTPS') NULL,
    `avatarKey` VARCHAR(500) NULL,
    `avatarAlt` VARCHAR(250) NULL,
    `isCompanyAttribution` BOOLEAN NOT NULL DEFAULT false,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `isPreviewFixture` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ArticleAuthor_slug_key`(`slug`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ArticleMedia` (
    `id` VARCHAR(30) NOT NULL,
    `source` ENUM('WEBSITE_PUBLIC', 'LEGACY_HTTPS') NOT NULL,
    `storageKey` VARCHAR(500) NOT NULL,
    `alt` VARCHAR(250) NOT NULL,
    `caption` VARCHAR(300) NULL,
    `width` INTEGER NULL,
    `height` INTEGER NULL,
    `isPreviewFixture` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Article` (
    `id` VARCHAR(30) NOT NULL,
    `sourceKey` VARCHAR(160) NULL,
    `legacyUrl` VARCHAR(500) NULL,
    `title` VARCHAR(220) NOT NULL,
    `slug` VARCHAR(190) NOT NULL,
    `excerpt` TEXT NOT NULL,
    `contentHtml` LONGTEXT NOT NULL,
    `status` ENUM('DRAFT', 'PUBLISHED', 'ARCHIVED') NOT NULL DEFAULT 'DRAFT',
    `publishedAt` DATETIME(3) NULL,
    `scheduledAt` DATETIME(3) NULL,
    `isFeatured` BOOLEAN NOT NULL DEFAULT false,
    `showOnHomepage` BOOLEAN NOT NULL DEFAULT false,
    `homepagePriority` INTEGER NOT NULL DEFAULT 0,
    `isPreviewFixture` BOOLEAN NOT NULL DEFAULT false,
    `businessDivision` ENUM('INDUSTRIAL_FASTENERS_BEARINGS', 'EDUCATIONAL_TOYS', 'FMCG_HEALTH_ESSENTIALS') NULL,
    `categoryId` VARCHAR(30) NOT NULL,
    `authorId` VARCHAR(30) NULL,
    `featuredMediaId` VARCHAR(30) NULL,
    `featuredImageAlt` VARCHAR(250) NULL,
    `featuredImageCaption` VARCHAR(300) NULL,
    `seoTitle` VARCHAR(160) NULL,
    `seoDescription` VARCHAR(320) NULL,
    `canonicalUrl` VARCHAR(500) NULL,
    `ogTitle` VARCHAR(160) NULL,
    `ogDescription` VARCHAR(320) NULL,
    `ogMediaId` VARCHAR(30) NULL,
    `noIndex` BOOLEAN NOT NULL DEFAULT false,
    `publishedVersion` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Article_sourceKey_key`(`sourceKey`),
    UNIQUE INDEX `Article_slug_key`(`slug`),
    INDEX `Article_status_scheduledAt_publishedAt_idx`(`status`, `scheduledAt`, `publishedAt`),
    INDEX `Article_isFeatured_status_publishedAt_idx`(`isFeatured`, `status`, `publishedAt`),
    INDEX `Article_showOnHomepage_status_homepagePriority_publishedAt_idx`(`showOnHomepage`, `status`, `homepagePriority`, `publishedAt`),
    INDEX `Article_categoryId_status_publishedAt_idx`(`categoryId`, `status`, `publishedAt`),
    INDEX `Article_businessDivision_status_publishedAt_idx`(`businessDivision`, `status`, `publishedAt`),
    INDEX `Article_isPreviewFixture_status_idx`(`isPreviewFixture`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ArticleTagAssignment` (
    `articleId` VARCHAR(30) NOT NULL,
    `tagId` VARCHAR(30) NOT NULL,

    INDEX `ArticleTagAssignment_tagId_idx`(`tagId`),
    PRIMARY KEY (`articleId`, `tagId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ArticleProductAssociation` (
    `articleId` VARCHAR(30) NOT NULL,
    `productId` VARCHAR(30) NOT NULL,
    `position` INTEGER NOT NULL DEFAULT 0,

    INDEX `ArticleProductAssociation_productId_idx`(`productId`),
    PRIMARY KEY (`articleId`, `productId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ArticleRevision` (
    `id` VARCHAR(30) NOT NULL,
    `articleId` VARCHAR(30) NOT NULL,
    `version` INTEGER NOT NULL,
    `isDraftRevision` BOOLEAN NOT NULL DEFAULT true,
    `title` VARCHAR(220) NOT NULL,
    `slug` VARCHAR(190) NOT NULL,
    `excerpt` TEXT NOT NULL,
    `contentHtml` LONGTEXT NOT NULL,
    `seoTitle` VARCHAR(160) NULL,
    `seoDescription` VARCHAR(320) NULL,
    `editorNote` VARCHAR(240) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ArticleRevision_articleId_isDraftRevision_version_idx`(`articleId`, `isDraftRevision`, `version`),
    UNIQUE INDEX `ArticleRevision_articleId_version_key`(`articleId`, `version`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ArticleSlugHistory` (
    `id` VARCHAR(30) NOT NULL,
    `articleId` VARCHAR(30) NOT NULL,
    `oldSlug` VARCHAR(190) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `ArticleSlugHistory_oldSlug_key`(`oldSlug`),
    INDEX `ArticleSlugHistory_articleId_idx`(`articleId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `Article` ADD CONSTRAINT `Article_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `ArticleCategory`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Article` ADD CONSTRAINT `Article_authorId_fkey` FOREIGN KEY (`authorId`) REFERENCES `ArticleAuthor`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Article` ADD CONSTRAINT `Article_featuredMediaId_fkey` FOREIGN KEY (`featuredMediaId`) REFERENCES `ArticleMedia`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Article` ADD CONSTRAINT `Article_ogMediaId_fkey` FOREIGN KEY (`ogMediaId`) REFERENCES `ArticleMedia`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ArticleTagAssignment` ADD CONSTRAINT `ArticleTagAssignment_articleId_fkey` FOREIGN KEY (`articleId`) REFERENCES `Article`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ArticleTagAssignment` ADD CONSTRAINT `ArticleTagAssignment_tagId_fkey` FOREIGN KEY (`tagId`) REFERENCES `ArticleTag`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ArticleProductAssociation` ADD CONSTRAINT `ArticleProductAssociation_articleId_fkey` FOREIGN KEY (`articleId`) REFERENCES `Article`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ArticleProductAssociation` ADD CONSTRAINT `ArticleProductAssociation_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `Product`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ArticleRevision` ADD CONSTRAINT `ArticleRevision_articleId_fkey` FOREIGN KEY (`articleId`) REFERENCES `Article`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ArticleSlugHistory` ADD CONSTRAINT `ArticleSlugHistory_articleId_fkey` FOREIGN KEY (`articleId`) REFERENCES `Article`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddCheckConstraints
ALTER TABLE `ArticleCategory` ADD CONSTRAINT `ArticleCategory_displayOrder_nonneg` CHECK (`displayOrder` >= 0);
ALTER TABLE `Article` ADD CONSTRAINT `Article_homepagePriority_nonneg` CHECK (`homepagePriority` >= 0);

