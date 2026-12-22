-- AlterTable
ALTER TABLE `ProductReview` ADD COLUMN `duplicateKey` CHAR(64) NULL,
    ADD COLUMN `payloadHash` CHAR(64) NULL,
    ADD COLUMN `privacyAcknowledgedAt` DATETIME(3) NULL,
    ADD COLUMN `privacyPolicyVersion` VARCHAR(40) NULL,
    ADD COLUMN `submissionKey` CHAR(36) NULL;

-- CreateIndex
CREATE UNIQUE INDEX `ProductReview_submissionKey_key` ON `ProductReview`(`submissionKey`);

-- CreateIndex
CREATE UNIQUE INDEX `ProductReview_duplicateKey_key` ON `ProductReview`(`duplicateKey`);
