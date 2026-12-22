# Refund Architecture (Phase 9A)

## Database Models (`20261219001400_admin_order_management`)

- **`OrderRefund`**: `refundReference` (`RVB-REF-YYYYMMDD-XXXXXX`), `orderId`, optional `paymentAttemptId`, `cancellationRequestId`, `returnCaseId`, `refundType` (`FULL` | `PARTIAL`), `status`, `requestedAmountInr`, `approvedAmountInr`, `confirmedRefundedAmountInr`, `currency` (`INR`), `reason`, unique `idempotencyKey`, unique `providerRefundReference`, `failureReason`, timestamps (`requestedAt`, `approvedAt`, `initiatedAt`, `initiationDeadlineAt`, `completedAt`, `failedAt`), creator/approver actor metadata, and `isPreviewFixture`.
- **`OrderRefundItem`**: Optional item-level quantity and INR allocation (`UNIQUE [refundId, orderItemId]`, `CHECK quantity >= 1`, `CHECK allocatedAmountInr >= 0`).
- **`OrderRefundStatusHistory`**: Append-only chronological transition log recording `fromStatus`, `toStatus`, `note`, `actorType`, `actorAdminId`, `actorEmail`, and `providerRef`.

## Refund Lifecycle (`REFUND_STATUS_ALLOWED_TRANSITIONS`)

- `REQUESTED` -> `APPROVED` | `REJECTED` | `CANCELLED`
- `APPROVED` -> `AWAITING_INITIATION` | `CANCELLED`
- `AWAITING_INITIATION` -> `PROCESSING` | `CANCELLED`
- `PROCESSING` -> `COMPLETED` | `FAILED`
- `FAILED` -> `AWAITING_INITIATION` | `CANCELLED`
- `COMPLETED` / `CANCELLED` / `REJECTED` -> *(Terminal)*

## Dual-Control Permissions & Phase 10 Execution Boundary

- Preparing a refund request requires `orders.refund`.
- Financial approval, cancellation, rejection, or moving to `AWAITING_INITIATION` requires the dedicated **`orders.refund.approve`** permission.
- `approvedAt` sets `initiationDeadlineAt = addBusinessDays(approvedAt, 5)` (standard Mon–Fri calendar; bank/gazetted holidays tracked operationally). Approval is distinct from initiation, and initiation is distinct from confirmed customer receipt.
- Live Razorpay refund execution belongs strictly to **Phase 10**. No production admin UI control marks a refund as `COMPLETED` manually; `recordVerifiedProviderRefundOutcome` is an internal webhook/test transition guarded by `FOR UPDATE` row locking and duplicate-event idempotency.
