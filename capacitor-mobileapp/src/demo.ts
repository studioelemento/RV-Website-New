// Imported only in Vite's explicit demo mode. No HTTP, push, storage or genuine records.
const createdAt = "2026-12-26T09:30:00.000Z";
const permissions = [
  "orders.read",
  "orders.update",
  "orders.cancel",
  "orders.customer_pii",
  "products.read",
  "inventory.read",
  "inventory.adjust",
  "reviews.read",
  "reviews.moderate",
  "enquiries.read",
  "enquiries.manage",
];
const state = {
  authenticated: true,
  admin: {
    id: "demo-admin",
    fullName: "Demo Administrator",
    email: "demo@example.invalid",
    status: "ACTIVE",
    mfaEnabled: false,
    roles: [{ key: "SUPER_ADMIN", name: "Super Administrator" }],
    permissions,
  },
  session: {
    id: "demo-session",
    createdAt,
    idleExpiresAt: "2099-01-01T00:00:00Z",
    expiresAt: "2099-01-01T00:00:00Z",
  },
};
let stock = 24;
let version = 1;
const product = {
  id: "demo-product",
  name: "Sample Wellness Blend",
  publication: "PUBLISHED",
  shortDescription:
    "Fictional product for client demonstrations. This workspace is not connected to RV Brothers customer or inventory data.",
  images: [],
  variants: [
    {
      id: "demo-variant",
      sku: "DEMO-WB-05",
      regularPrice: "750",
      salePrice: "690",
      weightGrams: "250",
      isActive: true,
    },
  ],
};
const inventory = () => ({
  variantId: "demo-variant",
  productId: product.id,
  productName: product.name,
  sku: "DEMO-WB-05",
  variantLabel: "Pack of 5",
  stockQuantity: stock,
  reservedQuantity: 2,
  availableQuantity: stock - 2,
  manageStock: true,
  stockStatus: stock > 2 ? "IN_STOCK" : "OUT_OF_STOCK",
  updatedAt: `demo-version-${version}`,
});
const orders = [
  {
    id: "demo-order-1",
    orderReference: "DEMO-1024",
    customerDisplayName: "Sample Customer",
    customer: {
      fullName: "Sample Customer",
      email: "customer@example.invalid",
      mobile: "Not a real phone number",
    },
    orderStatus: "CONFIRMED",
    paymentStatus: "PAID",
    createdAt,
    updatedAt: createdAt,
    finalPayableAmountInr: "1430",
    pricing: { finalPayableAmountInr: "1430" },
    itemCount: 2,
    deliveryAddress: null,
    items: [
      {
        id: "demo-line-1",
        productName: product.name,
        sku: "DEMO-WB-05",
        variationSummary: "Pack of 5",
        quantity: 2,
        unitEffectivePriceInr: "690",
      },
    ],
    nextActions: [
      {
        action: "BEGIN_PROCESSING",
        label: "Begin processing",
        blockedReason: null,
      },
    ],
    shipments: [] as Record<string, unknown>[],
    notes: [] as Record<string, unknown>[],
    cancellationRequests: [],
    returnCases: [],
    refunds: [],
  },
  {
    id: "demo-order-2",
    orderReference: "DEMO-1023",
    customerDisplayName: "Example Buyer",
    customer: {
      fullName: "Example Buyer",
      email: "buyer@example.invalid",
      mobile: "",
    },
    orderStatus: "PROCESSING",
    paymentStatus: "PAID",
    createdAt,
    updatedAt: createdAt,
    finalPayableAmountInr: "740",
    pricing: { finalPayableAmountInr: "740" },
    itemCount: 1,
    deliveryAddress: null,
    items: [
      {
        id: "demo-line-2",
        productName: product.name,
        sku: "DEMO-WB-05",
        variationSummary: "Pack of 5",
        quantity: 1,
        unitEffectivePriceInr: "690",
      },
    ],
    nextActions: [
      { action: "MARK_PACKED", label: "Mark packed", blockedReason: null },
    ],
    shipments: [] as Record<string, unknown>[],
    notes: [] as Record<string, unknown>[],
    cancellationRequests: [],
    returnCases: [],
    refunds: [],
  },
];
const reviews = [
  {
    id: "demo-review",
    displayName: "Demo Reviewer",
    rating: 5,
    title: "A sample customer review",
    body: "This fictional review demonstrates the moderation and public-response workflow.",
    bodyExcerpt: "A fictional review for demonstrating moderation.",
    status: "PENDING",
    createdAt,
    submittedAt: createdAt,
    verifiedPurchase: true,
    product: { id: product.id, name: product.name },
    reply: null as null | { body: string },
    images: [],
  },
];
const enquiries = [
  {
    id: "demo-enquiry",
    reference: "DEMO-ENQ-042",
    fullName: "Sample Business",
    email: "enquiry@example.invalid",
    mobile: "Not a real phone number",
    subject: "Sample bulk availability request",
    message:
      "This fictional enquiry demonstrates status changes, internal notes and email reply queuing.",
    status: "NEW",
    createdAt,
    updatedAt: createdAt,
    anonymizedAt: null,
    notes: [] as { id: string; content: string; createdAt: string }[],
    history: [],
  },
];
export function demoRequest(
  path: string,
  rawBody?: unknown,
  method = "GET",
): unknown {
  const [section, id, action] = new URL(path, "https://demo.invalid/").pathname
    .slice(1)
    .split("/");
  const query = new URL(path, "https://demo.invalid/").searchParams;
  const body = (rawBody ?? {}) as Record<string, unknown>;
  if (section === "login" || section === "verify")
    return {
      step: "AUTHENTICATED",
      sessionToken: "demo-token-never-sent-to-a-server",
      state,
    };
  if (section === "session") return state;
  if (section === "logout") return { loggedOut: true };
  if (section === "devices") return { registered: false };
  if (section === "activity")
    return {
      items: [
        {
          id: "demo-event-1",
          kind: "orders",
          recordId: orders[0].id,
          createdAt,
        },
        {
          id: "demo-event-2",
          kind: "reviews",
          recordId: reviews[0].id,
          createdAt,
        },
        {
          id: "demo-event-3",
          kind: "enquiries",
          recordId: enquiries[0].id,
          createdAt,
        },
      ],
    };
  if (section === "products") {
    if (!id)
      return {
        items: [
          {
            ...product,
            brandName: "Demo brand",
            skuSummary: "DEMO-WB-05",
            inventoryStatus: inventory().stockStatus,
            totalAvailableStock: stock - 2,
          },
        ].filter((item) =>
          item.name
            .toLowerCase()
            .includes((query.get("search") ?? "").toLowerCase()),
        ),
        pagination: { totalPages: 1 },
      };
    if (id !== product.id) throw new Error("Sample product not found.");
    if (action === "stock" && method === "POST") {
      if (body.expectedUpdatedAt !== inventory().updatedAt)
        throw new Error("Stock changed. Refresh the product before saving.");
      if (
        !Number.isSafeInteger(body.quantity) ||
        Number(body.quantity) < 2 ||
        Number(body.quantity) > 2147483647
      )
        throw new Error(
          "Quantity must be a whole number of at least the 2 reserved units.",
        );
      stock = Number(body.quantity);
      version++;
      return { ok: true };
    }
    return {
      product,
      inventory: {
        items: [inventory()],
        pagination: { page: 1, totalPages: 1 },
      },
    };
  }
  if (section === "orders") {
    const order = orders.find((item) => item.id === id);
    if (!id)
      return {
        items: orders.filter(
          (item) =>
            (!query.get("status") ||
              item.orderStatus === query.get("status")) &&
            `${item.orderReference} ${item.customerDisplayName}`
              .toLowerCase()
              .includes((query.get("search") ?? "").toLowerCase()),
        ),
        totalPages: 1,
      };
    if (!order) throw new Error("Sample order not found.");
    if (action === "status") {
      const transitions = {
        BEGIN_PROCESSING: ["PROCESSING", "MARK_PACKED", "Mark packed"],
        MARK_PACKED: ["PACKED", "MARK_SHIPPED", "Mark shipped"],
        MARK_SHIPPED: ["SHIPPED", "CONFIRM_DELIVERY", "Confirm delivery"],
        CONFIRM_DELIVERY: ["DELIVERED", "", ""],
      };
      const next = transitions[body.action as keyof typeof transitions];
      if (
        !next ||
        !order.nextActions.some((item) => item.action === body.action)
      )
        throw new Error("Refresh available order actions.");
      order.orderStatus = next[0];
      order.nextActions = next[1]
        ? [{ action: next[1], label: next[2], blockedReason: null }]
        : [];
    }
    if (action === "note")
      order.notes.push({ id: crypto.randomUUID(), content: body.content });
    if (action === "shipment")
      order.shipments.push({
        id: crypto.randomUUID(),
        courierName: body.courierName,
        trackingNumber: body.trackingNumber,
      });
    return order;
  }
  if (section === "reviews") {
    if (!id)
      return {
        items: reviews.filter(
          (item) =>
            (!query.get("status") || item.status === query.get("status")) &&
            `${item.displayName} ${item.body}`
              .toLowerCase()
              .includes((query.get("search") ?? "").toLowerCase()),
        ),
        pagination: { totalPages: 1 },
      };
    const review = reviews.find((item) => item.id === id);
    if (!review) throw new Error("Sample review not found.");
    if (action === "moderate") {
      const next = {
        APPROVE: "APPROVED",
        REJECT: "REJECTED",
        HIDE: "HIDDEN",
        SPAM: "SPAM",
        RESTORE: "APPROVED",
        RETURN_TO_PENDING: "PENDING",
      };
      if (body.action === "REJECT" && !String(body.reason ?? "").trim())
        throw new Error("Provide a rejection reason.");
      review.status = next[body.action as keyof typeof next] ?? review.status;
    }
    if (action === "reply") review.reply = { body: String(body.message) };
    return review;
  }
  if (section === "enquiries") {
    if (!id)
      return {
        items: enquiries.filter(
          (item) =>
            (!query.get("status") || item.status === query.get("status")) &&
            `${item.subject} ${item.fullName}`
              .toLowerCase()
              .includes((query.get("search") ?? "").toLowerCase()),
        ),
      };
    const enquiry = enquiries.find((item) => item.id === id);
    if (!enquiry) throw new Error("Sample enquiry not found.");
    if (action === "status") enquiry.status = String(body.status);
    if (action === "note")
      enquiry.notes.push({
        id: crypto.randomUUID(),
        content: String(body.content),
        createdAt,
      });
    if (action === "reply") return { queued: true, demo: true };
    return enquiry;
  }
  throw new Error("This action is not part of the mobile demonstration.");
}
