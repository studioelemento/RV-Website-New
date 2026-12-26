import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Box,
  Check,
  ChevronRight,
  ClipboardList,
  Mail,
  MessageSquare,
  Package,
  RefreshCw,
  Search,
  ShieldCheck,
  Star,
  Truck,
} from "lucide-react";
import type { AdminSessionStateDto } from "../../shared/admin";
import type {
  AdminProductDetailDto,
  AdminProductListResponseDto,
  AdminInventoryItemDto,
} from "../../shared/admin-catalogue";
import type {
  AdminOrderDetailDto,
  AdminOrderListResponseDto,
} from "../../shared/admin-orders";
import {
  ALLOWED_REVIEW_MODERATION_ACTIONS,
  type AdminReviewDetailDto,
  type AdminReviewListResponseDto,
} from "../../shared/admin-reviews";
import type { AdminEnquiryListItemDto } from "../../shared/cms";
import type { MobileActivity, MobileSection } from "../../shared/mobile-admin";
import { api, demoMode, productImage } from "./platform";
import {
  Badge,
  Card,
  date,
  Desktop,
  Empty,
  Field,
  Loading,
  money,
  Notice,
  titleCase,
  type Confirmation,
} from "./ui";
export const sectionIcons = {
  orders: ClipboardList,
  products: Package,
  reviews: Star,
  enquiries: MessageSquare,
};
const headings = {
  orders: ["Orders", "From confirmed to delivered. Keep every order moving."],
  products: [
    "Products",
    "Your catalogue at a glance. Stock updates within reach.",
  ],
  reviews: ["Reviews", "Listen, moderate and respond with confidence."],
  enquiries: ["Enquiries", "Good conversations build lasting relationships."],
};
function useRemote<T>(path: string, revision = 0) {
  const [result, setResult] = useState<{
    data?: T;
    error?: string;
    busy: boolean;
  }>({ busy: true });
  useEffect(() => {
    let alive = true;
    void api<T>(path)
      .then((data) => {
        if (alive) setResult({ data, busy: false });
      })
      .catch((error) => {
        if (alive) setResult({ error: error.message, busy: false });
      });
    return () => {
      alive = false;
    };
  }, [path, revision]);
  return result;
}
type Row = {
  id: string;
  title: string;
  subtitle: string;
  status: string;
  extra: string;
  icon: typeof Package;
  image?: string | null;
};
export function ListScreen({
  section,
  open,
}: {
  section: MobileSection;
  open: (id: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const path = `${section}?page=${page}&search=${encodeURIComponent(query)}&status=${status}`;
  return (
    <>
      <section className="page-intro">
        <span className="eyebrow">WORKSPACE / {section}</span>
        <h1>
          {headings[section][0]}
          <span className="title-dot">.</span>
        </h1>
        <p>{headings[section][1]}</p>
      </section>
      <div className="toolbar">
        <form
          className="search"
          onSubmit={(event) => {
            event.preventDefault();
            setQuery(search.trim());
            setPage(1);
          }}
        >
          <Search size={18} />
          <input
            aria-label={`Search ${section}`}
            placeholder={`Search ${section}…`}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <button aria-label="Submit search" type="submit">
            <ArrowUpRight size={19} />
          </button>
        </form>
        <button
          className="icon-button"
          aria-label="Refresh records"
          onClick={() => setRevision((value) => value + 1)}
        >
          <RefreshCw size={19} />
        </button>
      </div>
      <div className="list-caption">
        <span>YOUR {section.toUpperCase()}</span>
        {section !== "products" && (
          <div className="segmented">
            <button
              className={!status ? "selected" : ""}
              onClick={() => {
                setStatus("");
                setPage(1);
              }}
            >
              All
            </button>
            <button
              className={status ? "selected" : ""}
              onClick={() => {
                setStatus(
                  section === "reviews"
                    ? "PENDING"
                    : section === "orders"
                      ? "CONFIRMED"
                      : "NEW",
                );
                setPage(1);
              }}
            >
              {section === "reviews" ? "Pending" : "New"}
            </button>
          </div>
        )}
      </div>
      <Records
        key={`${path}:${revision}`}
        path={path}
        section={section}
        open={open}
        page={page}
        setPage={setPage}
        retry={() => setRevision((value) => value + 1)}
      />
      <Desktop path={`/${section}`} />
    </>
  );
}
function Records({
  path,
  section,
  open,
  page,
  setPage,
  retry,
}: {
  path: string;
  section: MobileSection;
  open: (id: string) => void;
  page: number;
  setPage: (page: number) => void;
  retry: () => void;
}) {
  const { data, error, busy } = useRemote<
    | AdminOrderListResponseDto
    | AdminProductListResponseDto
    | AdminReviewListResponseDto
    | { items: AdminEnquiryListItemDto[] }
  >(path);
  if (busy) return <Loading />;
  if (error)
    return (
      <>
        <Notice>{error}</Notice>
        <button className="button secondary" onClick={retry}>
          Retry
        </button>
      </>
    );
  const result = data!;
  let pages = 1;
  let rows: Row[] = [];
  if (section === "orders") {
    const list = result as AdminOrderListResponseDto;
    pages = list.totalPages;
    rows = list.items.map((item) => ({
      id: item.id,
      title: item.orderReference,
      subtitle: item.customerDisplayName,
      status: item.orderStatus,
      extra: `${money(item.finalPayableAmountInr)} · ${titleCase(item.paymentStatus)}`,
      icon: ClipboardList,
    }));
  }
  if (section === "products") {
    const list = result as AdminProductListResponseDto;
    pages = list.pagination.totalPages;
    rows = list.items.map((item) => ({
      id: item.id,
      title: item.name,
      subtitle: `${item.brandName} · ${item.skuSummary}`,
      status: item.inventoryStatus,
      extra: `${item.totalAvailableStock ?? "Unconfigured"} available`,
      icon: Package,
      image: productImage(item.thumbnailUrl),
    }));
  }
  if (section === "reviews") {
    const list = result as AdminReviewListResponseDto;
    pages = list.pagination.totalPages;
    rows = list.items.map((item) => ({
      id: item.id,
      title: item.product.name,
      subtitle: item.bodyExcerpt,
      status: item.status,
      extra: `${item.rating}/5 · ${item.displayName}`,
      icon: Star,
    }));
  }
  if (section === "enquiries")
    rows = (result as { items: AdminEnquiryListItemDto[] }).items.map(
      (item) => ({
        id: item.id,
        title: item.subject,
        subtitle: `${item.fullName} · ${item.reference}`,
        status: item.status,
        extra: date(item.createdAt),
        icon: Mail,
      }),
    );
  return (
    <>
      {!rows.length && (
        <Empty>
          No {section} match this search. Try another search or filter.
        </Empty>
      )}
      <div className="record-list">
        {rows.map((row) => (
          <button
            key={row.id}
            className="record-card"
            aria-label={`Open ${row.title}`}
            onClick={() => open(row.id)}
          >
            <div className="record-top">
              <span className="record-icon">
                {row.image ? (
                  <img src={row.image} alt="" loading="lazy" />
                ) : (
                  <row.icon size={23} strokeWidth={1.6} />
                )}
              </span>
              <Badge>{row.status}</Badge>
            </div>
            <h2>{row.title}</h2>
            <p>{row.subtitle}</p>
            <div className="record-bottom">
              <span>{row.extra}</span>
              <ChevronRight size={18} />
            </div>
          </button>
        ))}
      </div>
      {pages > 1 && (
        <div className="pagination">
          <button
            className="button secondary"
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
          >
            Previous
          </button>
          <span>
            {page} / {pages}
          </span>
          <button
            className="button secondary"
            disabled={page >= pages}
            onClick={() => setPage(page + 1)}
          >
            Next
          </button>
        </div>
      )}
    </>
  );
}
type ProductData = {
  product: AdminProductDetailDto;
  inventory: {
    items: AdminInventoryItemDto[];
    pagination: { page: number; totalPages: number };
  };
};
export type Ask = (confirmation: Confirmation) => void;
type Actions = {
  save: (action: string, body: unknown, message: string) => Promise<void>;
  ask: Ask;
  canManage: boolean;
};
export function DetailScreen({
  section,
  id,
  session,
  ask,
}: {
  section: MobileSection;
  id: string;
  session: AdminSessionStateDto;
  ask: Ask;
}) {
  const [revision, setRevision] = useState(0);
  const [page, setPage] = useState(1);
  const [notice, setNotice] = useState("");
  const saving = useRef(false);
  const path = `${section}/${encodeURIComponent(id)}?page=${page}`;
  async function save(action: string, body: unknown, message: string) {
    if (saving.current) throw new Error("An update is already in progress.");
    saving.current = true;
    try {
      await api(`${section}/${id}/${action}`, body);
      setNotice(message);
      setRevision((value) => value + 1);
    } finally {
      saving.current = false;
    }
  }
  const can = (permission: string) =>
    session.admin.permissions.includes(permission as never);
  return (
    <>
      {notice && <Notice>{notice}</Notice>}
      <RecordDetail
        key={`${path}:${revision}`}
        path={path}
        section={section}
        ask={ask}
        save={save}
        canManage={can(
          section === "products"
            ? "inventory.adjust"
            : section === "reviews"
              ? "reviews.moderate"
              : section === "enquiries"
                ? "enquiries.manage"
                : "orders.update",
        )}
        canCancel={can("orders.cancel")}
        canReadInventory={can("inventory.read")}
        page={page}
        setPage={setPage}
        retry={() => setRevision((value) => value + 1)}
      />
      <Desktop path={`/${section}/${id}`} />
    </>
  );
}
function RecordDetail(
  props: Actions & {
    path: string;
    section: MobileSection;
    canCancel: boolean;
    canReadInventory: boolean;
    page: number;
    setPage: (page: number) => void;
    retry: () => void;
  },
) {
  const { data, error, busy } = useRemote<unknown>(props.path);
  if (busy) return <Loading />;
  if (error || !data)
    return (
      <>
        <Notice>
          {error || "This record is unavailable or you no longer have access."}
        </Notice>
        <button className="button secondary" onClick={props.retry}>
          Reload
        </button>
      </>
    );
  if (props.section === "products") {
    const item = data as ProductData;
    return (
      <>
        <ProductDetail
          {...props}
          canManage={props.canManage && props.canReadInventory}
          item={item}
        />
        {item.inventory.pagination.totalPages > 1 && (
          <div className="pagination">
            <button
              disabled={props.page <= 1}
              onClick={() => props.setPage(props.page - 1)}
            >
              Previous SKUs
            </button>
            <span>
              {props.page}/{item.inventory.pagination.totalPages}
            </span>
            <button
              disabled={props.page >= item.inventory.pagination.totalPages}
              onClick={() => props.setPage(props.page + 1)}
            >
              Next SKUs
            </button>
          </div>
        )}
      </>
    );
  }
  if (props.section === "orders")
    return <OrderDetail {...props} order={data as AdminOrderDetailDto} />;
  if (props.section === "reviews")
    return <ReviewDetail {...props} review={data as AdminReviewDetailDto} />;
  return <EnquiryDetail {...props} enquiry={data as AdminEnquiryListItemDto} />;
}
function DetailTitle({
  eyebrow,
  title,
  status,
}: {
  eyebrow: string;
  title: string;
  status: string;
}) {
  return (
    <section className="page-intro compact">
      <span className="eyebrow">{eyebrow}</span>
      <h1>{title}</h1>
      <Badge>{status}</Badge>
    </section>
  );
}
function ActionForm({
  title,
  button,
  children,
  action,
  ask,
  message,
  destructive = false,
}: {
  title: string;
  button: string;
  children: ReactNode;
  action: (data: FormData) => Promise<void>;
  ask: Ask;
  message: string;
  destructive?: boolean;
}) {
  return (
    <Card>
      <form
        onSubmit={(event: FormEvent<HTMLFormElement>) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          ask({ title, message, action: () => action(data), destructive });
        }}
      >
        <h2>{title}</h2>
        {children}
        <button
          className={`button ${destructive ? "danger" : ""}`}
          type="submit"
        >
          {button}
          <ArrowUpRight size={17} />
        </button>
      </form>
    </Card>
  );
}
const value = (data: FormData, name: string) =>
  String(data.get(name) ?? "").trim();
function ProductDetail({
  item,
  canManage,
  save,
  ask,
}: Actions & { item: ProductData }) {
  const product = item.product;
  return (
    <>
      <DetailTitle
        eyebrow="PRODUCT / VIEW & STOCK"
        title={product.name}
        status={product.publication}
      />
      {product.images.map((image) => {
        const url = productImage(image.url);
        return url ? (
          <div className="product-photo" key={image.id ?? image.url}>
            <img src={url} alt={image.alt || product.name} />
          </div>
        ) : null;
      })}
      <Card>
        <h2>Product overview</h2>
        <p>
          {product.shortDescription.replace(/<[^>]+>/g, " ") ||
            "No short description available."}
        </p>
        <div className="readonly">
          <ShieldCheck size={17} />
          <span>
            Pricing, content and product setup are managed in the desktop
            dashboard.
          </span>
        </div>
      </Card>
      <div className="section-label">VARIANTS & STOCK</div>
      {product.variants.map((variant) => (
        <Card key={variant.id ?? variant.sku}>
          <div className="split">
            <h2>{variant.sku}</h2>
            <Badge>{variant.isActive ? "ACTIVE" : "INACTIVE"}</Badge>
          </div>
          <div className="metric-row">
            <div>
              <span>Regular price</span>
              <strong>{money(variant.regularPrice)}</strong>
            </div>
            <div>
              <span>Sale price</span>
              <strong>
                {variant.salePrice ? money(variant.salePrice) : "—"}
              </strong>
            </div>
            <div>
              <span>Weight</span>
              <strong>{variant.weightGrams || "—"} g</strong>
            </div>
          </div>
        </Card>
      ))}
      {item.inventory.items.map((stock) => (
        <Card key={`${stock.variantId}:${stock.updatedAt}`}>
          <div className="split">
            <div>
              <span className="eyebrow">{stock.variantLabel}</span>
              <h2>{stock.sku}</h2>
            </div>
            <Box size={25} strokeWidth={1.5} />
          </div>
          <Badge>{stock.stockStatus}</Badge>
          <div className="metric-row">
            <div>
              <span>Physical</span>
              <strong>{stock.stockQuantity ?? "—"}</strong>
            </div>
            <div>
              <span>Reserved</span>
              <strong>{stock.reservedQuantity}</strong>
            </div>
            <div>
              <span>Available</span>
              <strong>{stock.availableQuantity ?? "—"}</strong>
            </div>
          </div>
          {canManage && stock.manageStock ? (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                const quantity = Number(
                  new FormData(event.currentTarget).get("quantity"),
                );
                ask({
                  title: "Update physical stock?",
                  message: `Set ${stock.sku} to ${quantity} units. Reserved stock remains protected.`,
                  action: () =>
                    save(
                      "stock",
                      {
                        variantId: stock.variantId,
                        quantity,
                        expectedUpdatedAt: stock.updatedAt,
                      },
                      "Stock quantity updated.",
                    ),
                });
              }}
            >
              <Field
                label="Physical stock quantity"
                name="quantity"
                type="number"
                min={0}
                max={2147483647}
                step={1}
                required
                defaultValue={stock.stockQuantity ?? 0}
              />
              <button className="button" type="submit">
                Update stock <Check size={17} />
              </button>
            </form>
          ) : (
            <div className="readonly">
              {stock.manageStock
                ? "Stock is view-only for your role."
                : "Configure stock management in the desktop dashboard."}
            </div>
          )}
        </Card>
      ))}
    </>
  );
}
function OrderDetail({
  order,
  save,
  ask,
  canManage,
  canCancel,
}: Actions & { order: AdminOrderDetailDto; canCancel: boolean }) {
  return (
    <>
      <DetailTitle
        eyebrow={`ORDER / ${date(order.createdAt)}`}
        title={order.orderReference}
        status={order.orderStatus}
      />
      <Card className="order-total">
        <span className="eyebrow">ORDER TOTAL</span>
        <strong>{money(order.pricing.finalPayableAmountInr)}</strong>
        <Badge>{order.paymentStatus}</Badge>
      </Card>
      <Card>
        <h2>Customer & delivery</h2>
        <p className="strong">{order.customer.fullName}</p>
        {order.customer.email && <p>{order.customer.email}</p>}
        {order.customer.mobile && <p>{order.customer.mobile}</p>}
        {order.deliveryAddress && (
          <p>
            {[
              order.deliveryAddress.recipientName,
              order.deliveryAddress.addressLine1,
              order.deliveryAddress.locality,
              order.deliveryAddress.city,
              order.deliveryAddress.stateName,
              order.deliveryAddress.postalCode,
            ]
              .filter(Boolean)
              .join(", ")}
          </p>
        )}
      </Card>
      <Card>
        <h2>Order items</h2>
        {order.items.map((item) => (
          <div className="line-item" key={item.id}>
            <span className="record-icon">
              <Package size={22} />
            </span>
            <div>
              <strong>{item.productName}</strong>
              <p>
                {item.sku} · {item.variationSummary}
              </p>
              <span>
                {item.quantity} × {money(item.unitEffectivePriceInr)}
              </span>
            </div>
          </div>
        ))}
      </Card>
      {canManage && order.nextActions.length > 0 && (
        <Card>
          <h2>Next step</h2>
          {order.nextActions.map((action) => (
            <div key={action.action}>
              {action.blockedReason && <Notice>{action.blockedReason}</Notice>}
              <button
                className="button"
                disabled={!!action.blockedReason}
                onClick={() =>
                  ask({
                    title: action.label,
                    message: `Confirm this change for ${order.orderReference}?`,
                    action: () =>
                      save(
                        "status",
                        {
                          action: action.action,
                          expectedUpdatedAt: order.updatedAt,
                        },
                        "Order status updated.",
                      ),
                  })
                }
              >
                {action.label}
                <ArrowUpRight size={17} />
              </button>
            </div>
          ))}
        </Card>
      )}
      {order.shipments.map((shipment) => (
        <Card key={shipment.id}>
          <div className="split">
            <h2>{shipment.courierName}</h2>
            <Truck size={23} />
          </div>
          <p>{shipment.trackingNumber || "Tracking number not recorded"}</p>
        </Card>
      ))}
      {canManage && ["PROCESSING", "PACKED"].includes(order.orderStatus) && (
        <ActionForm
          title="Shipment details"
          button="Save shipment"
          ask={ask}
          message="Record these shipment details? This does not mark the order as shipped."
          action={(data) =>
            save(
              "shipment",
              {
                courierName: value(data, "courier"),
                trackingNumber: value(data, "tracking"),
                trackingUrl: value(data, "trackingUrl"),
              },
              "Shipment details recorded.",
            )
          }
        >
          <Field label="Courier name" name="courier" required maxLength={120} />
          <Field label="Tracking number" name="tracking" maxLength={120} />
          <Field
            label="Tracking URL (optional)"
            name="trackingUrl"
            type="url"
            maxLength={500}
          />
        </ActionForm>
      )}
      {canManage && (
        <ActionForm
          title="Internal order note"
          button="Save note"
          ask={ask}
          message="Add this internal note to the order?"
          action={(data) =>
            save(
              "note",
              { content: value(data, "note") },
              "Internal note saved.",
            )
          }
        >
          <Field
            label="Note"
            name="note"
            multiline
            required
            minLength={2}
            maxLength={2000}
          />
        </ActionForm>
      )}
      {order.notes.map((note) => (
        <Card key={note.id}>
          <span className="eyebrow">INTERNAL NOTE</span>
          <p>{note.content}</p>
        </Card>
      ))}
      {order.cancellationRequests.map((request) => (
        <Card key={request.id}>
          <h2>Cancellation request</h2>
          <Badge>{request.status}</Badge>
          <p>{request.reason}</p>
          {canCancel &&
            ["PENDING_REVIEW", "UNDER_REVIEW"].includes(request.status) && (
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  const data = new FormData(event.currentTarget);
                  const decision = value(data, "decision");
                  ask({
                    title: "Cancellation decision",
                    message:
                      "Approval may create a refund obligation; it does not confirm that money has been returned to the customer.",
                    destructive: decision === "APPROVE",
                    action: () =>
                      save(
                        "cancellation",
                        {
                          requestId: request.id,
                          decision,
                          note: value(data, "note"),
                          restorePhysicalStock: data.get("restore") === "on",
                        },
                        "Cancellation decision recorded.",
                      ),
                  });
                }}
              >
                <label className="field">
                  <span>Decision</span>
                  <select name="decision">
                    <option value="UNDER_REVIEW">Under review</option>
                    <option value="APPROVE">Approve</option>
                    <option value="REJECT">Reject</option>
                  </select>
                </label>
                <Field
                  label="Decision note (minimum 5 characters)"
                  name="note"
                  required
                  minLength={5}
                  maxLength={1000}
                  multiline
                />
                <label className="checkbox">
                  <input type="checkbox" name="restore" />
                  <span>
                    Restore physical stock only if returned and saleable
                  </span>
                </label>
                <button className="button secondary" type="submit">
                  Record decision
                </button>
              </form>
            )}
        </Card>
      ))}
      {(order.returnCases.length > 0 || order.refunds.length > 0) && (
        <Card>
          <h2>Returns & refunds</h2>
          {order.returnCases.map((item) => (
            <p key={item.id}>
              {item.caseReference} · {titleCase(item.status)}
            </p>
          ))}
          {order.refunds.map((item) => (
            <p key={item.id}>
              {item.refundReference} · {money(item.requestedAmountInr)} ·{" "}
              {titleCase(item.status)}
            </p>
          ))}
          <p>
            Advanced return and refund administration is available in the
            desktop dashboard.
          </p>
        </Card>
      )}
    </>
  );
}
function ReviewDetail({
  review,
  save,
  ask,
  canManage,
}: Actions & { review: AdminReviewDetailDto }) {
  return (
    <>
      <DetailTitle
        eyebrow="CUSTOMER REVIEW"
        title={review.product.name}
        status={review.status}
      />
      <Card>
        <div className="rating" aria-label={`${review.rating} out of 5 stars`}>
          {Array.from({ length: 5 }, (_, index) => (
            <Star
              key={index}
              size={22}
              fill={index < review.rating ? "currentColor" : "none"}
            />
          ))}
        </div>
        <h2>{review.displayName}</h2>
        {review.verifiedPurchase && (
          <div className="verified">
            <ShieldCheck size={15} />
            Verified purchase
          </div>
        )}
        {review.title && <h3>{review.title}</h3>}
        <p className="preserve">{review.body}</p>
        {review.reply && (
          <blockquote>
            <span className="eyebrow">RV BROTHERS RESPONSE</span>
            <p>{review.reply.body}</p>
          </blockquote>
        )}
      </Card>
      {canManage && (
        <>
          <ActionForm
            title="Moderate review"
            button="Save moderation"
            ask={ask}
            message="Apply this moderation decision to the review?"
            action={(data) =>
              save(
                "moderate",
                {
                  action: value(data, "action"),
                  reason: value(data, "reason"),
                },
                "Review moderation saved.",
              )
            }
          >
            <label className="field">
              <span>Action</span>
              <select name="action">
                {ALLOWED_REVIEW_MODERATION_ACTIONS[review.status].map(
                  (action) => (
                    <option key={action} value={action}>
                      {titleCase(action)}
                    </option>
                  ),
                )}
              </select>
            </label>
            <Field
              label="Reason (required when rejecting)"
              name="reason"
              multiline
              maxLength={500}
            />
          </ActionForm>
          <ActionForm
            title="Official response"
            button="Publish response"
            ask={ask}
            message="Publish this official response? It will be public when the review is visible."
            action={(data) =>
              save(
                "reply",
                { message: value(data, "reply") },
                "Official response published.",
              )
            }
          >
            <Field
              label="Public response"
              name="reply"
              multiline
              required
              minLength={5}
              maxLength={2000}
              defaultValue={review.reply?.body ?? ""}
            />
          </ActionForm>
        </>
      )}
    </>
  );
}
function EnquiryDetail({
  enquiry,
  save,
  ask,
  canManage,
}: Actions & { enquiry: AdminEnquiryListItemDto }) {
  const replyDraft = useRef({ message: "", id: crypto.randomUUID() });
  return (
    <>
      <DetailTitle
        eyebrow={`ENQUIRY / ${enquiry.reference}`}
        title={enquiry.subject}
        status={enquiry.status}
      />
      <Card>
        <h2>{enquiry.fullName}</h2>
        <p>{enquiry.email}</p>
        <p>{enquiry.mobile}</p>
        <div className="divider" />
        <p className="preserve">{enquiry.message}</p>
        <span className="muted">{date(enquiry.createdAt)}</span>
      </Card>
      {canManage && !enquiry.anonymizedAt && (
        <>
          <ActionForm
            title="Respond by email"
            button="Queue email reply"
            ask={ask}
            message={
              demoMode
                ? "Simulate queuing this reply? No email is sent in demo mode."
                : `Queue this email reply to ${enquiry.email}?`
            }
            action={(data) => {
              const message = value(data, "reply");
              if (replyDraft.current.message !== message)
                replyDraft.current = { message, id: crypto.randomUUID() };
              return save(
                "reply",
                { message, requestId: replyDraft.current.id },
                "Email reply queued. Delivery is not yet confirmed.",
              );
            }}
          >
            <Field
              label="Email response"
              name="reply"
              multiline
              required
              minLength={2}
              maxLength={4000}
            />
            <p className="muted">
              Replies use the configured mail service. Queued does not mean
              delivered.
            </p>
          </ActionForm>
          <ActionForm
            title="Update enquiry"
            button="Save status"
            ask={ask}
            message="Change this enquiry's status?"
            action={(data) =>
              save(
                "status",
                { status: value(data, "status") },
                "Enquiry status updated.",
              )
            }
          >
            <label className="field">
              <span>Status</span>
              <select name="status" defaultValue={enquiry.status}>
                {[
                  "NEW",
                  "IN_PROGRESS",
                  "AWAITING_RESPONSE",
                  "RESOLVED",
                  "CLOSED",
                  "SPAM",
                ].map((status) => (
                  <option key={status}>{status}</option>
                ))}
              </select>
            </label>
          </ActionForm>
          <ActionForm
            title="Internal note"
            button="Save note"
            ask={ask}
            message="Add this internal note to the enquiry?"
            action={(data) =>
              save(
                "note",
                { content: value(data, "note") },
                "Internal note saved.",
              )
            }
          >
            <Field
              label="Note"
              name="note"
              multiline
              required
              minLength={2}
              maxLength={1000}
            />
          </ActionForm>
        </>
      )}
      {enquiry.notes.map((note) => (
        <Card key={note.id}>
          <span className="eyebrow">
            INTERNAL NOTE / {date(note.createdAt)}
          </span>
          <p>{note.content}</p>
        </Card>
      ))}
    </>
  );
}
export function ActivityScreen({
  open,
  pushStatus,
  enable,
}: {
  open: (section: MobileSection, id: string) => void;
  pushStatus: string;
  enable: () => void;
}) {
  const [revision, setRevision] = useState(0);
  return (
    <>
      <section className="page-intro">
        <span className="eyebrow">YOUR BUSINESS, CONNECTED</span>
        <h1>
          Activity<span className="title-dot">.</span>
        </h1>
        <p>A little less checking. A little more doing.</p>
      </section>
      <Card className="notification-card">
        <span className="record-icon">
          <ArrowDownLeft size={22} />
        </span>
        <h2>Stay one step ahead</h2>
        <p>{pushStatus}</p>
        <button className="button" onClick={enable}>
          {demoMode ? "Preview notifications" : "Enable / retry notifications"}
          <ArrowUpRight size={17} />
        </button>
      </Card>
      <div className="list-caption">
        <span>RECENT ACTIVITY</span>
        <button
          className="icon-button"
          aria-label="Refresh activity"
          onClick={() => setRevision((value) => value + 1)}
        >
          <RefreshCw size={18} />
        </button>
      </div>
      <ActivityItems key={revision} open={open} />
    </>
  );
}
function ActivityItems({
  open,
}: {
  open: (section: MobileSection, id: string) => void;
}) {
  const { data, busy, error } = useRemote<{ items: MobileActivity[] }>(
    "activity",
  );
  if (busy) return <Loading />;
  if (error) return <Notice>{error}</Notice>;
  return (
    <>
      {!data?.items.length && (
        <Empty>No recent activity for your permitted sections.</Empty>
      )}
      {data?.items.map((item) => (
        <button
          className="activity-item"
          key={item.id}
          onClick={() => open(item.kind, item.recordId)}
        >
          <span className="activity-dot" />
          <span>
            <strong>
              New{" "}
              {item.kind === "orders"
                ? "confirmed order"
                : item.kind === "reviews"
                  ? "customer review"
                  : "customer enquiry"}
            </strong>
            <small>{date(item.createdAt)} · Open record</small>
          </span>
          <ChevronRight size={18} />
        </button>
      ))}
    </>
  );
}
