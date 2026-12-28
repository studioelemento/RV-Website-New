import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, Image, Linking, Pressable, RefreshControl, ScrollView, Switch, Text, View } from "react-native";
import type { AdminSessionStateDto } from "../../shared/admin";
import type { AdminProductListResponseDto, AdminProductDetailDto, AdminInventoryItemDto } from "../../shared/admin-catalogue";
import type { AdminOrderDetailDto, AdminOrderListResponseDto } from "../../shared/admin-orders";
import type { AdminReviewListResponseDto, AdminReviewDetailDto } from "../../shared/admin-reviews";
import type { AdminEnquiryListItemDto } from "../../shared/cms";
import type { MobileActivity, MobileSection } from "../../shared/mobile-admin";
import { api } from "./api";
import { Button, Card, Field, Message, Tag, colors, s } from "./ui";

type Row = { id: string; title: string; subtitle: string; tag: string; extra?: string; image?: string | null };
const date = (value: string) => new Date(value).toLocaleDateString();
const money = (value: string | null) => value === null ? "—" : `₹${Number(value).toLocaleString("en-IN")}`;
function imageUri(value: string | null | undefined) {
  if (!value) return null;
  if (/^https:\/\//.test(value)) return value;
  const base = process.env.EXPO_PUBLIC_WEBSITE_URL;
  return base?.startsWith("https://") && value.startsWith("/") && !value.startsWith("//") ? `${base.replace(/\/+$/, "")}${value}` : null;
}
export function DesktopLink({ path = "/" }: { path?: string }) {
  return <Button secondary onPress={() => {
    const raw = process.env.EXPO_PUBLIC_ADMIN_URL;
    try { if (!raw || new URL(raw).protocol !== "https:") throw new Error(); void Linking.openURL(`${raw.replace(/\/+$/, "")}${path}`); }
    catch { Alert.alert("Desktop dashboard", "The desktop dashboard URL has not been configured in this build."); }
  }}>Open full dashboard in browser ↗</Button>;
}

export function ListScreen({ section, open }: { section: MobileSection; open: (id: string) => void }) {
  const [search, setSearch] = useState(""); const [query, setQuery] = useState(""); const [page, setPage] = useState(1);
  const [filter, setFilter] = useState(""); const [rows, setRows] = useState<Row[]>([]); const [pages, setPages] = useState(1);
  const [busy, setBusy] = useState(false); const [error, setError] = useState(""); const [revision, setRevision] = useState(0);
  useEffect(() => { let alive = true; setBusy(true); setError(""); setRows([]);
    const path = `${section}?page=${page}&search=${encodeURIComponent(query)}&status=${filter}`;
    async function load() {
      let result: Row[]; let totalPages = 1;
      if (section === "orders") { const data = await api<AdminOrderListResponseDto>(path); totalPages = data.totalPages; result = data.items.map(item => ({ id: item.id, title: item.orderReference, subtitle: `${item.customerDisplayName} · ${date(item.createdAt)}`, tag: item.orderStatus, extra: `${money(item.finalPayableAmountInr)} · ${item.paymentStatus}` })); }
      else if (section === "products") { const data = await api<AdminProductListResponseDto>(path); totalPages = data.pagination.totalPages; result = data.items.map(item => ({ id: item.id, title: item.name, subtitle: `${item.brandName} · ${item.skuSummary}`, tag: item.inventoryStatus, extra: `${item.totalAvailableStock ?? "Unconfigured"} available · ${item.publication}`, image: item.thumbnailUrl })); }
      else if (section === "reviews") { const data = await api<AdminReviewListResponseDto>(path); totalPages = data.pagination.totalPages; result = data.items.map(item => ({ id: item.id, title: `${"★".repeat(item.rating)} · ${item.displayName}`, subtitle: `${item.product.name}\n${item.bodyExcerpt}`, tag: item.status })); }
      else { const data = await api<{ items: AdminEnquiryListItemDto[] }>(path); result = data.items.map(item => ({ id: item.id, title: item.subject, subtitle: `${item.fullName} · ${item.reference}`, tag: item.status, extra: date(item.createdAt) })); }
      if (alive) { setRows(result); setPages(totalPages); }
    }
    load().catch(error => { if (alive) setError(error.message); }).finally(() => { if (alive) setBusy(false); });
    return () => { alive = false; };
  }, [section, page, query, filter, revision]);
  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.content} refreshControl={<RefreshControl refreshing={busy} onRefresh={() => setRevision(value => value + 1)} tintColor={colors.green} />}>
    <Text style={s.heading}>{section.charAt(0).toUpperCase() + section.slice(1)}</Text>
    <Field label="Search" placeholder={`Search ${section}`} value={search} onChangeText={setSearch} returnKeyType="search" onSubmitEditing={() => { setPage(1); setQuery(search.trim()); }} />
    <Button secondary onPress={() => { setPage(1); setQuery(search.trim()); }}>Search</Button>
    {section !== "products" && <View style={s.row}><Button secondary onPress={() => { setFilter(""); setPage(1); }}>All</Button><Button secondary onPress={() => { setFilter(section === "orders" ? "CONFIRMED" : section === "reviews" ? "PENDING" : "NEW"); setPage(1); }}>{section === "reviews" ? "Pending" : "New"}</Button></View>}
    {!!error && <><Message>{error}</Message><Button secondary onPress={() => setRevision(value => value + 1)}>Retry</Button></>}
    {busy && <ActivityIndicator color={colors.green} />}
    {!busy && !error && rows.length === 0 && <Card><Text style={s.body}>No {section} match this search.</Text></Card>}
    {rows.map(row => <Pressable key={row.id} accessibilityRole="button" accessibilityLabel={`Open ${row.title}`} onPress={() => open(row.id)}><Card>
      <View style={s.row}><Tag>{row.tag.replaceAll("_", " ")}</Tag><Text style={s.muted}>↗</Text></View>
      {imageUri(row.image) && <Image source={{ uri: imageUri(row.image)! }} style={{ width: 76, height: 76, borderRadius: 12 }} resizeMode="contain" />}
      <Text style={s.subheading}>{row.title}</Text><Text style={s.muted}>{row.subtitle}</Text>{row.extra && <Text style={s.body}>{row.extra}</Text>}
    </Card></Pressable>)}
    {pages > 1 && <><Text style={s.muted}>Page {page} of {pages}</Text><View style={s.row}><Button secondary disabled={page <= 1 || busy} onPress={() => setPage(value => value - 1)}>Previous</Button><Button secondary disabled={page >= pages || busy} onPress={() => setPage(value => value + 1)}>Next</Button></View></>}
    <DesktopLink path={section === "products" ? "/products" : `/${section}`} />
  </ScrollView>;
}

type ProductData = { product: AdminProductDetailDto; inventory: { items: AdminInventoryItemDto[]; pagination: { page: number; totalPages: number } } };
export function DetailScreen({ section, id, state }: { section: MobileSection; id: string; state: AdminSessionStateDto }) {
  const [data, setData] = useState<unknown>(null); const [busy, setBusy] = useState(false); const [saving, setSaving] = useState(false); const [error, setError] = useState(""); const [notice, setNotice] = useState(""); const [revision, setRevision] = useState(0); const [stockPage, setStockPage] = useState(1);
  useEffect(() => { let alive = true; setBusy(true); setError(""); setData(null);
    api(`${section}/${encodeURIComponent(id)}?page=${stockPage}`).then(result => { if (alive) setData(result); }).catch(error => { if (alive) setError(error.message); }).finally(() => { if (alive) setBusy(false); }); return () => { alive = false; };
  }, [section, id, revision, stockPage]);
  async function save(action: string, body: unknown, confirmation: string) {
    if (saving) return;
    setSaving(true); setError(""); setNotice("");
    try { await api(`${section}/${id}/${action}`, body); setNotice(confirmation); setRevision(value => value + 1); }
    catch (error) { setError(error instanceof Error ? error.message : "Unable to save. Refresh and try again."); }
    finally { setSaving(false); }
  }
  const permissions = state.admin.permissions;
  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.content} refreshControl={<RefreshControl refreshing={busy} onRefresh={() => setRevision(value => value + 1)} />}>
    {!!error && <Message>{error}</Message>}{!!notice && <Card><Text accessibilityLiveRegion="polite" style={s.body}>{notice}</Text></Card>}
    {busy ? <ActivityIndicator color={colors.green} /> : !data ? <Card><Text style={s.body}>This record is unavailable.</Text><Button secondary onPress={() => setRevision(value => value + 1)}>Reload</Button></Card> : <>
      {section === "orders" && <OrderDetail order={data as AdminOrderDetailDto} save={save} busy={saving} canManage={permissions.includes("orders.update")} canCancel={permissions.includes("orders.cancel")} />}
      {section === "reviews" && <ReviewDetail review={data as AdminReviewDetailDto} save={save} busy={saving} canManage={permissions.includes("reviews.moderate")} />}
      {section === "enquiries" && <EnquiryDetail enquiry={data as AdminEnquiryListItemDto} save={save} busy={saving} canManage={permissions.includes("enquiries.manage")} />}
      {section === "products" && <><ProductDetail data={data as ProductData} save={save} busy={saving} canManage={permissions.includes("inventory.adjust") && permissions.includes("inventory.read")} />{(data as ProductData).inventory.pagination.totalPages > 1 && <View style={s.row}><Button secondary disabled={stockPage <= 1} onPress={() => setStockPage(value => value - 1)}>Previous SKUs</Button><Button secondary disabled={stockPage >= (data as ProductData).inventory.pagination.totalPages} onPress={() => setStockPage(value => value + 1)}>Next SKUs</Button></View>}</>}
    </>}
    <DesktopLink path={section === "products" ? `/products/${id}` : section === "orders" ? `/orders/${id}` : `/${section}`} />
  </ScrollView>;
}
type Save = (action: string, body: unknown, confirmation: string) => Promise<void>;
type Actions = { save: Save; busy: boolean; canManage: boolean };
function StockRow({ item, save, busy, canManage }: Actions & { item: AdminInventoryItemDto }) {
  const [quantity, setQuantity] = useState(String(item.stockQuantity ?? ""));
  return <Card><Text style={s.subheading}>{item.sku}</Text><Text style={s.muted}>{item.variantLabel}</Text><Tag>{item.stockStatus.replaceAll("_", " ")}</Tag>
    <Text style={s.body}>Physical {item.stockQuantity ?? "—"} · Reserved {item.reservedQuantity} · Available {item.availableQuantity ?? "—"}</Text>
    {canManage && item.manageStock ? <><Field label="Physical stock quantity" keyboardType="number-pad" value={quantity} onChangeText={setQuantity} /><Button disabled={busy || !/^\d+$/.test(quantity)} onPress={() => Alert.alert("Confirm stock count", `Set ${item.sku} physical stock to ${quantity}? Reserved stock will remain protected.`, [{ text: "Cancel", style: "cancel" }, { text: "Update stock", onPress: () => { void save("stock", { variantId: item.variantId, quantity: Number(quantity), expectedUpdatedAt: item.updatedAt }, "Stock quantity updated."); } }])}>Update stock quantity</Button></> : <Text style={s.muted}>{item.manageStock ? "Stock viewing only for your role." : "Configure stock management in the desktop dashboard."}</Text>}
  </Card>;
}
function ProductDetail({ data, ...actions }: Actions & { data: ProductData }) {
  const product = data.product;
  return <><Text style={s.heading}>{product.name}</Text><Tag>{product.publication}</Tag>{product.images.filter(image => imageUri(image.url)).map(image => <Image key={image.id ?? image.url} accessibilityLabel={image.alt || product.name} source={{ uri: imageUri(image.url)! }} style={{ height: 220, width: "100%", borderRadius: 18, backgroundColor: "#fff" }} resizeMode="contain" />)}<Card><Text style={s.body}>{product.shortDescription.replace(/<[^>]+>/g, " ") || "No short description."}</Text><Text style={s.muted}>Pricing, content, media, product setup and other changes are managed in the desktop dashboard.</Text></Card>{product.variants.map(variant => <Card key={variant.id ?? variant.sku}><Text style={s.subheading}>{variant.sku}</Text><Text style={s.body}>Regular {money(variant.regularPrice)} · Sale {variant.salePrice ? money(variant.salePrice) : "—"}</Text><Text style={s.muted}>Weight {variant.weightGrams || "—"} g · {variant.isActive ? "Active" : "Inactive"}</Text></Card>)}<Text style={s.subheading}>Stock by SKU</Text>{data.inventory.items.map(item => <StockRow key={`${item.variantId}:${item.updatedAt}`} item={item} {...actions} />)}</>;
}
function OrderDetail({ order, save, busy, canManage, canCancel }: Actions & { order: AdminOrderDetailDto; canCancel: boolean }) {
  const [note, setNote] = useState(""); const [courier, setCourier] = useState(""); const [tracking, setTracking] = useState(""); const [trackingUrl, setTrackingUrl] = useState("");
  return <><Text style={s.heading}>{order.orderReference}</Text><Tag>{order.orderStatus}</Tag><Card><Text style={s.subheading}>{money(order.pricing.finalPayableAmountInr)}</Text><Text style={s.body}>{order.customer.fullName}</Text><Text style={s.muted}>{order.paymentStatus} · {date(order.createdAt)}</Text>{order.customer.email && <Text selectable style={s.body}>{order.customer.email}</Text>}{order.customer.mobile && <Text selectable style={s.body}>{order.customer.mobile}</Text>}{order.deliveryAddress && <Text selectable style={s.body}>{[order.deliveryAddress.recipientName, order.deliveryAddress.addressLine1, order.deliveryAddress.locality, order.deliveryAddress.city, order.deliveryAddress.stateName, order.deliveryAddress.postalCode].filter(Boolean).join(", ")}</Text>}</Card>
    {order.items.map(item => <Card key={item.id}><Text style={s.subheading}>{item.productName}</Text><Text style={s.muted}>{item.sku} · {item.variationSummary}</Text><Text style={s.body}>{item.quantity} × {money(item.unitEffectivePriceInr)}</Text></Card>)}
    {canManage && order.nextActions.map(action => <Card key={action.action}><Text style={s.body}>{action.label}</Text>{action.blockedReason && <Message>{action.blockedReason}</Message>}<Button disabled={busy || !!action.blockedReason} onPress={() => Alert.alert(action.label, `Confirm this change for ${order.orderReference}?`, [{ text: "Cancel", style: "cancel" }, { text: "Confirm", onPress: () => { void save("status", { action: action.action, expectedUpdatedAt: order.updatedAt, note }, "Order status updated."); } }])}>{action.label}</Button></Card>)}
    {order.shipments.map(shipment => <Card key={shipment.id}><Text style={s.subheading}>{shipment.courierName}</Text><Text selectable style={s.body}>{shipment.trackingNumber || "No tracking number"}</Text></Card>)}
    {canManage && ["PROCESSING", "PACKED"].includes(order.orderStatus) && <Card><Text style={s.subheading}>Shipment details</Text><Field label="Courier name" value={courier} onChangeText={setCourier} /><Field label="Tracking number" value={tracking} onChangeText={setTracking} /><Field label="Tracking URL (optional)" value={trackingUrl} onChangeText={setTrackingUrl} autoCapitalize="none" /><Button disabled={busy || !courier.trim()} onPress={() => { void save("shipment", { courierName: courier, trackingNumber: tracking, trackingUrl }, "Shipment details recorded."); }}>Save shipment</Button></Card>}
    {canManage && <Card><Field label="Internal order note" value={note} onChangeText={setNote} multiline /><Button secondary disabled={busy || note.trim().length < 2} onPress={() => { void save("note", { content: note }, "Internal note saved."); }}>Save note</Button></Card>}
    {order.notes.map(entry => <Card key={entry.id}><Text style={s.body}>{entry.content}</Text></Card>)}
    {order.cancellationRequests.map(request => <Cancellation key={request.id} request={request} save={save} busy={busy} canManage={canCancel} />)}
    {(order.returnCases.length > 0 || order.refunds.length > 0) && <Card><Text style={s.subheading}>Returns and refunds</Text>{order.returnCases.map(item => <Text key={item.id} style={s.body}>{item.caseReference} · {item.status}</Text>)}{order.refunds.map(item => <Text key={item.id} style={s.body}>{item.refundReference} · {money(item.requestedAmountInr)} · {item.status}</Text>)}<Text style={s.muted}>Advanced return processing and refund administration use the full dashboard.</Text></Card>}
  </>;
}
function Cancellation({ request, save, busy, canManage }: Actions & { request: AdminOrderDetailDto["cancellationRequests"][number] }) {
  const [note, setNote] = useState(""); const [restoreStock, setRestoreStock] = useState(false);
  return <Card><Text style={s.subheading}>Cancellation request</Text><Tag>{request.status}</Tag><Text style={s.body}>{request.reason}</Text>{canManage && ["PENDING_REVIEW", "UNDER_REVIEW"].includes(request.status) && <><Field label="Decision note" value={note} onChangeText={setNote} multiline /><View style={s.row}><Text style={[s.muted, { flex: 1 }]}>Restore physical stock only if it is returned and saleable</Text><Switch accessibilityLabel="Restore physical stock on cancellation" value={restoreStock} onValueChange={setRestoreStock} /></View>{["UNDER_REVIEW", "APPROVE", "REJECT"].map(decision => <Button key={decision} secondary disabled={busy || (decision === "REJECT" && note.trim().length < 5)} onPress={() => Alert.alert("Cancellation decision", `${decision.replaceAll("_", " ")} this request? Approval may create a refund obligation; it does not confirm payment back to the customer.`, [{ text: "Cancel", style: "cancel" }, { text: "Confirm", onPress: () => { void save("cancellation", { requestId: request.id, decision, note, restorePhysicalStock: restoreStock }, "Cancellation decision recorded."); } }])}>{decision.replaceAll("_", " ")}</Button>)}</>}</Card>;
}
function ReviewDetail({ review, save, busy, canManage }: Actions & { review: AdminReviewDetailDto }) {
  const [reason, setReason] = useState(""); const [reply, setReply] = useState("");
  return <><Text style={s.heading}>{review.product.name}</Text><Tag>{review.status}</Tag><Card><Text style={s.subheading}>{"★".repeat(review.rating)} · {review.displayName}</Text>{review.title && <Text style={s.subheading}>{review.title}</Text>}<Text selectable style={s.body}>{review.body}</Text>{review.reply && <><Text style={s.muted}>Official response</Text><Text style={s.body}>{review.reply.body}</Text></>}</Card>
    {canManage && <Card><Field label="Moderation reason (required for rejection)" value={reason} onChangeText={setReason} multiline />{["APPROVE", "REJECT", "HIDE", "RETURN_TO_PENDING"].map(action => <Button key={action} secondary={action !== "APPROVE"} disabled={busy || (action === "REJECT" && !reason.trim())} onPress={() => Alert.alert("Confirm moderation", `${action.replaceAll("_", " ")} this review?`, [{ text: "Cancel", style: "cancel" }, { text: "Confirm", onPress: () => { void save("moderate", { action, reason }, "Review moderation saved."); } }])}>{action.replaceAll("_", " ")}</Button>)}<Field label="Public official response" value={reply} onChangeText={setReply} multiline /><Button disabled={busy || reply.trim().length < 2} onPress={() => Alert.alert("Publish response", "This response will be public when the review is visible. Publish it?", [{ text: "Cancel", style: "cancel" }, { text: "Publish", onPress: () => { void save("reply", { message: reply }, "Official response published."); } }])}>Publish response</Button></Card>}
  </>;
}
function EnquiryDetail({ enquiry, save, busy, canManage }: Actions & { enquiry: AdminEnquiryListItemDto }) {
  const [reply, setReply] = useState(""); const [note, setNote] = useState(""); const [requestId, setRequestId] = useState(() => `reply_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`);
  return <><Text style={s.heading}>{enquiry.subject}</Text><Tag>{enquiry.status}</Tag><Card><Text style={s.subheading}>{enquiry.fullName}</Text><Text style={s.muted}>{enquiry.reference} · {date(enquiry.createdAt)}</Text><Text selectable style={s.body}>{enquiry.email}</Text><Text selectable style={s.body}>{enquiry.mobile}</Text><Text selectable style={s.body}>{enquiry.message}</Text></Card>
    {canManage && !enquiry.anonymizedAt && <><Card><Field label="Email response" value={reply} onChangeText={value => { setReply(value); setRequestId(`reply_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`); }} multiline /><Text style={s.muted}>Your reply is queued for email delivery. Delivery depends on the configured mail service.</Text><Button disabled={busy || reply.trim().length < 2} onPress={() => Alert.alert("Send enquiry response", `Queue this email reply to ${enquiry.email}?`, [{ text: "Cancel", style: "cancel" }, { text: "Queue reply", onPress: () => { void save("reply", { message: reply, requestId }, "Email reply queued. This does not yet confirm delivery."); } }])}>Queue email reply</Button></Card>
      <Card><Text style={s.subheading}>Enquiry status</Text>{["IN_PROGRESS", "AWAITING_RESPONSE", "RESOLVED", "CLOSED", "SPAM"].filter(status => status !== enquiry.status).map(status => <Button key={status} secondary disabled={busy} onPress={() => Alert.alert("Change status", `Mark this enquiry ${status.replaceAll("_", " ")}?`, [{ text: "Cancel", style: "cancel" }, { text: "Confirm", onPress: () => { void save("status", { status }, "Enquiry status updated."); } }])}>{status.replaceAll("_", " ")}</Button>)}</Card>
      <Card><Field label="Internal note" value={note} onChangeText={setNote} multiline /><Button secondary disabled={busy || note.trim().length < 2} onPress={() => { void save("note", { content: note }, "Internal note saved."); }}>Save internal note</Button></Card></>}
    {enquiry.notes.map(entry => <Card key={entry.id}><Text style={s.muted}>{date(entry.createdAt)}</Text><Text style={s.body}>{entry.content}</Text></Card>)}
  </>;
}

export function ActivityScreen({ open, notificationStatus, enable }: { open: (kind: MobileSection, id: string) => void; notificationStatus: string; enable: () => void }) {
  const [items, setItems] = useState<MobileActivity[]>([]); const [error, setError] = useState(""); const [busy, setBusy] = useState(false); const [revision, setRevision] = useState(0);
  useEffect(() => { let alive = true; setBusy(true); api<{ items: MobileActivity[] }>("activity").then(data => { if (alive) setItems(data.items); }).catch(error => { if (alive) setError(error.message); }).finally(() => { if (alive) setBusy(false); }); return () => { alive = false; }; }, [revision]);
  return <ScrollView contentContainerStyle={s.content} refreshControl={<RefreshControl refreshing={busy} onRefresh={() => setRevision(value => value + 1)} />}><Text style={s.heading}>Activity</Text><Card><Text style={s.subheading}>Stay up to date</Text><Text style={s.muted}>{notificationStatus}</Text><Button onPress={enable}>Enable / retry notifications</Button></Card>{error && <Message>{error}</Message>}{items.map(item => <Pressable key={item.id} accessibilityRole="button" onPress={() => open(item.kind, item.recordId)}><Card><Tag>{item.kind.toUpperCase()}</Tag><Text style={s.body}>New {item.kind === "orders" ? "confirmed order" : item.kind === "reviews" ? "review" : "enquiry"}</Text><Text style={s.muted}>{date(item.createdAt)} · Open record ↗</Text></Card></Pressable>)}{!busy && !items.length && <Text style={s.muted}>No recent activity for your permitted sections.</Text>}</ScrollView>;
}
