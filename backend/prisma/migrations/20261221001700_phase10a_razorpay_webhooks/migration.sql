-- CreateTable
CREATE TABLE `PaymentWebhookEvent` (
    `id` VARCHAR(30) NOT NULL,
    `provider` ENUM('RAZORPAY', 'SMTP', 'CLOUDFLARE_TURNSTILE', 'GOOGLE_ANALYTICS') NOT NULL DEFAULT 'RAZORPAY',
    `mode` ENUM('TEST', 'LIVE') NOT NULL,
    `eventId` VARCHAR(120) NOT NULL,
    `eventType` VARCHAR(80) NOT NULL,
    `signatureVerified` BOOLEAN NOT NULL DEFAULT false,
    `processingStatus` ENUM('RECEIVED', 'PROCESSED', 'IGNORED', 'FAILED', 'EXCEPTION') NOT NULL DEFAULT 'RECEIVED',
    `payloadHash` CHAR(64) NOT NULL,
    `orderReference` VARCHAR(32) NULL,
    `gatewayOrderId` VARCHAR(100) NULL,
    `gatewayPaymentId` VARCHAR(100) NULL,
    `gatewayRefundId` VARCHAR(100) NULL,
    `outcomeCode` VARCHAR(80) NULL,
    `errorMessage` VARCHAR(400) NULL,
    `receivedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `processedAt` DATETIME(3) NULL,

    INDEX `PaymentWebhookEvent_mode_receivedAt_idx`(`mode`, `receivedAt`),
    INDEX `PaymentWebhookEvent_orderReference_idx`(`orderReference`),
    INDEX `PaymentWebhookEvent_gatewayOrderId_idx`(`gatewayOrderId`),
    UNIQUE INDEX `PaymentWebhookEvent_provider_eventId_key`(`provider`, `eventId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
