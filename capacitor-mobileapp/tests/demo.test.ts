import assert from "node:assert/strict";
import test from "node:test";
import { demoRequest } from "../src/demo";
import { apiBaseUrl } from "../src/config";

test("HTTP is allowed only for loopback addresses in explicit emulator builds", () => {
  assert.equal(apiBaseUrl("https://api.example.com", "production"), "https://api.example.com");
  assert.equal(apiBaseUrl("http://127.0.0.1:3001", "emulator"), "http://127.0.0.1:3001");
  for (const mode of ["production", "development", "demo"]) assert.equal(apiBaseUrl("http://127.0.0.1:3001", mode), null);
  for (const url of ["http://example.com", "http://localhost.evil.invalid", "http://192.168.1.5", "https://user:password@example.com", "https://api.example.com/#x", "https://api.example.com/?x=1"]) assert.equal(apiBaseUrl(url, "emulator"), null);
});
import {
  mobilePermissionFor,
  normalizeMobilePushToken,
  parseMobileTarget,
} from "../../shared/mobile-admin";

test("mobile permissions never grant catalogue/settings writes", () => {
  assert.equal(
    mobilePermissionFor("POST", ["products", "id", "stock"]),
    "inventory.adjust",
  );
  for (const action of ["price", "content", "images", "delete"])
    assert.equal(mobilePermissionFor("POST", ["products", "id", action]), null);
  assert.equal(mobilePermissionFor("POST", ["settings"]), null);
});
test("push routing and provider keys reject ambiguous or truncated input", () => {
  assert.equal(
    normalizeMobilePushToken(undefined, "ExpoPushToken[existing_token]"),
    "ExpoPushToken[existing_token]",
  );
  assert.equal(
    normalizeMobilePushToken("FCM", "a".repeat(251)),
    `FCM:${"a".repeat(251)}`,
  );
  for (const token of [
    "a".repeat(252),
    "bad token",
    " ExpoPushToken[existing_token]",
  ])
    assert.equal(normalizeMobilePushToken("FCM", token), null);
  assert.equal(normalizeMobilePushToken("OTHER", "a".repeat(30)), null);
  assert.equal(
    parseMobileTarget({ kind: "orders", recordId: "../settings" }),
    null,
  );
  assert.deepEqual(
    parseMobileTarget({ kind: "reviews", recordId: "review-1" }),
    { section: "reviews", id: "review-1" },
  );
});
test("demo stock preserves reservations and rejects stale revisions", () => {
  const result = demoRequest("products/demo-product") as {
    inventory: { items: { updatedAt: string; stockQuantity: number }[] };
  };
  const before = result.inventory.items[0];
  assert.throws(
    () =>
      demoRequest(
        "products/demo-product/stock",
        { expectedUpdatedAt: before.updatedAt, quantity: 1 },
        "POST",
      ),
    /reserved/,
  );
  demoRequest(
    "products/demo-product/stock",
    { expectedUpdatedAt: before.updatedAt, quantity: 32 },
    "POST",
  );
  assert.throws(
    () =>
      demoRequest(
        "products/demo-product/stock",
        { expectedUpdatedAt: before.updatedAt, quantity: 30 },
        "POST",
      ),
    /Refresh/,
  );
  assert.equal(
    (demoRequest("products/demo-product") as typeof result).inventory.items[0]
      .stockQuantity,
    32,
  );
});
test("demo moderation and order actions persist only in memory", () => {
  assert.throws(
    () =>
      demoRequest(
        "reviews/demo-review/moderate",
        { action: "REJECT", reason: "" },
        "POST",
      ),
    /reason/,
  );
  demoRequest("reviews/demo-review/moderate", { action: "APPROVE" }, "POST");
  assert.equal(
    (demoRequest("reviews/demo-review") as { status: string }).status,
    "APPROVED",
  );
  demoRequest(
    "orders/demo-order-1/status",
    { action: "BEGIN_PROCESSING" },
    "POST",
  );
  assert.equal(
    (demoRequest("orders/demo-order-1") as { orderStatus: string }).orderStatus,
    "PROCESSING",
  );
  assert.throws(
    () =>
      demoRequest(
        "orders/demo-order-1/status",
        { action: "BEGIN_PROCESSING" },
        "POST",
      ),
    /Refresh/,
  );
  assert.deepEqual(
    demoRequest(
      "enquiries/demo-enquiry/reply",
      { message: "Fictional reply" },
      "POST",
    ),
    { queued: true, demo: true },
  );
});
