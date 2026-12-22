-- CreateTable
CREATE TABLE `Enquiry` (
    `id` VARCHAR(30) NOT NULL,
    `reference` VARCHAR(32) NOT NULL,
    `submissionKey` CHAR(36) NOT NULL,
    `payloadHash` CHAR(64) NOT NULL,
    `duplicateKey` CHAR(64) NOT NULL,
    `fullName` VARCHAR(120) NOT NULL,
    `organisation` VARCHAR(160) NULL,
    `email` VARCHAR(254) NOT NULL,
    `mobile` VARCHAR(16) NOT NULL,
    `category` ENUM('GENERAL', 'INDUSTRIAL_FASTENERS_BEARINGS', 'EDUCATIONAL_TOYS', 'FMCG_HEALTH_ESSENTIALS', 'DISTRIBUTION_PARTNERSHIPS', 'PRODUCT_ORDER_SUPPORT') NOT NULL,
    `subject` VARCHAR(160) NOT NULL,
    `message` TEXT NOT NULL,
    `status` ENUM('NEW', 'IN_PROGRESS', 'AWAITING_RESPONSE', 'RESOLVED', 'CLOSED', 'SPAM') NOT NULL DEFAULT 'NEW',
    `privacyAcknowledgedAt` DATETIME(3) NOT NULL,
    `sourcePage` VARCHAR(100) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Enquiry_reference_key`(`reference`),
    UNIQUE INDEX `Enquiry_submissionKey_key`(`submissionKey`),
    UNIQUE INDEX `Enquiry_duplicateKey_key`(`duplicateKey`),
    INDEX `Enquiry_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `Enquiry_category_createdAt_idx`(`category`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `EnquiryStatusHistory` (
    `id` VARCHAR(30) NOT NULL,
    `enquiryId` VARCHAR(30) NOT NULL,
    `previousStatus` ENUM('NEW', 'IN_PROGRESS', 'AWAITING_RESPONSE', 'RESOLVED', 'CLOSED', 'SPAM') NULL,
    `status` ENUM('NEW', 'IN_PROGRESS', 'AWAITING_RESPONSE', 'RESOLVED', 'CLOSED', 'SPAM') NOT NULL,
    `changedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `EnquiryStatusHistory_enquiryId_changedAt_idx`(`enquiryId`, `changedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `EnquiryNote` (
    `id` VARCHAR(30) NOT NULL,
    `enquiryId` VARCHAR(30) NOT NULL,
    `content` TEXT NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `EnquiryNote_enquiryId_createdAt_idx`(`enquiryId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `EnquiryStatusHistory` ADD CONSTRAINT `EnquiryStatusHistory_enquiryId_fkey` FOREIGN KEY (`enquiryId`) REFERENCES `Enquiry`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `EnquiryNote` ADD CONSTRAINT `EnquiryNote_enquiryId_fkey` FOREIGN KEY (`enquiryId`) REFERENCES `Enquiry`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
