"use client";

import {
  adminReviewLimits,
  type AdminReviewListItemDto,
  type AdminReviewListResponseDto,
  type AdminReviewModerationAction,
} from "@shared/admin-reviews";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  MessageSquareText,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Star,
  XCircle,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  AdminButton,
  AdminConfirmationDialog,
  AdminDataTable,
  AdminDateInput,
  AdminModalDialog,
  AdminPageHeader,
  AdminSearchInput,
  AdminSectionPanel,
  AdminStatusBadge,
  AdminTextarea,
  useAdminToast,
  type AdminTableColumn,
} from "@/components/ui";
import { resolveAdminAssetPreviewUrl } from "@/lib/catalogue-media-url";
import { ReviewDetailPanel } from "./review-detail-panel";

type ReviewsManagementViewProps = {
  initialData: AdminReviewListResponseDto;
  canModerate: boolean;
  includeFixtures: boolean;
  initialQuery: {
    search: string;
    status: string;
    productId: string;
    rating: string;
    source: string;
    fromDate: string;
    toDate: string;
    sort: string;
    page: number;
    limit: number;
  };
};

function statusTone(status: AdminReviewListItemDto["status"]) {
  if (status === "APPROVED") return "success";
  if (status === "PENDING") return "warning";
  if (status === "REJECTED" || status === "SPAM") return "danger";
  return "neutral";
}

const dateFmt = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});

function formatDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : dateFmt.format(d);
}

const STATUS_TABS = [
  { key: "", label: "All reviews" },
  { key: "PENDING", label: "Pending" },
  { key: "APPROVED", label: "Approved" },
  { key: "REJECTED", label: "Rejected" },
  { key: "HIDDEN", label: "Hidden" },
  { key: "SPAM", label: "Spam" },
] as const;

export function ReviewsManagementView({
  initialData,
  canModerate,
  includeFixtures,
  initialQuery,
}: ReviewsManagementViewProps) {
  const router = useRouter();
  const { pushToast } = useAdminToast();
  const [data, setData] = useState<AdminReviewListResponseDto>(initialData);
  const [query, setQuery] = useState(initialQuery);
  const [searchDraft, setSearchDraft] = useState(initialQuery.search);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [inspectedReviewId, setInspectedReviewId] = useState<string | null>(null);

  const [bulkAction, setBulkAction] = useState<AdminReviewModerationAction | null>(null);
  const [bulkReason, setBulkReason] = useState("");
  const [bulkBusy, setBulkBusy] = useState(false);

  const [quickConfirm, setQuickConfirm] = useState<{
    item: AdminReviewListItemDto;
    action: AdminReviewModerationAction;
  } | null>(null);
  const [quickBusy, setQuickBusy] = useState(false);

  const fetchReviews = useCallback(
    async (next: typeof query) => {
      setLoading(true);
      setErrorMsg(null);
      const params = new URLSearchParams();
      if (next.search.trim()) params.set("search", next.search.trim());
      if (next.status) params.set("status", next.status);
      if (next.productId) params.set("productId", next.productId);
      if (next.rating) params.set("rating", next.rating);
      if (next.source) params.set("source", next.source);
      if (next.fromDate) params.set("fromDate", next.fromDate);
      if (next.toDate) params.set("toDate", next.toDate);
      if (next.sort !== "newest") params.set("sort", next.sort);
      if (next.page > 1) params.set("page", String(next.page));
      if (next.limit !== 15) params.set("limit", String(next.limit));
      if (includeFixtures) params.set("fixturePreview", "1");

      const qs = params.toString();
      router.replace(qs ? `/reviews?${qs}` : "/reviews", { scroll: false });

      try {
        const res = await fetch(`/api/reviews${qs ? `?${qs}` : ""}`, { cache: "no-store" });
        const payload = await res.json();
        if (!res.ok || payload?.ok !== true || !payload.data) {
          setErrorMsg(payload?.error?.message || "Failed to load reviews.");
          return;
        }
        setData(payload.data as AdminReviewListResponseDto);
        setSelectedIds([]);
      } catch {
        setErrorMsg("Unable to reach review moderation service.");
      } finally {
        setLoading(false);
      }
    },
    [includeFixtures, router],
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchDraft !== query.search) {
        const next = { ...query, search: searchDraft, page: 1 };
        setQuery(next);
        void fetchReviews(next);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [searchDraft, query, fetchReviews]);

  function applyQuery(partial: Partial<typeof query>) {
    const next = { ...query, ...partial, page: partial.page ?? 1 };
    setQuery(next);
    void fetchReviews(next);
  }

  async function handleQuickModeration(item: AdminReviewListItemDto, action: AdminReviewModerationAction) {
    setQuickBusy(true);
    try {
      const res = await fetch(`/api/reviews/${encodeURIComponent(item.id)}/moderate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const payload = await res.json();
      if (!res.ok || payload?.ok !== true) {
        pushToast({
          title: "Moderation failed",
          description: payload?.error?.message || "Could not update review status.",
          tone: "danger",
        });
        return;
      }
      setQuickConfirm(null);
      pushToast({ title: "Review updated", description: `Updated "${item.displayName}" review.`, tone: "success" });
      void fetchReviews(query);
    } catch {
      pushToast({ title: "Network error", description: "Could not update review status.", tone: "danger" });
    } finally {
      setQuickBusy(false);
    }
  }

  async function handleBulkExecute() {
    if (!bulkAction || selectedIds.length === 0) return;
    if ((bulkAction === "REJECT" || bulkAction === "SPAM") && !bulkReason.trim()) {
      pushToast({
        title: "Reason required",
        description: "Provide an internal moderation reason for bulk rejection or spam actions.",
        tone: "warning",
      });
      return;
    }
    setBulkBusy(true);
    try {
      const res = await fetch("/api/reviews/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reviewIds: selectedIds,
          action: bulkAction,
          reason: bulkReason.trim() || null,
        }),
      });
      const payload = await res.json();
      if (!res.ok || payload?.ok !== true) {
        pushToast({
          title: "Bulk moderation failed",
          description: payload?.error?.message || "Selected reviews could not be updated.",
          tone: "danger",
        });
        return;
      }
      const { updatedIds, skipped } = payload.data as { updatedIds: string[]; skipped: { id: string; reason: string }[] };
      setBulkAction(null);
      setBulkReason("");
      pushToast({
        title: "Bulk moderation complete",
        description:
          skipped.length > 0
            ? `Updated ${updatedIds.length} review(s); skipped ${skipped.length} ineligible row(s).`
            : `Updated ${updatedIds.length} review(s).`,
        tone: "success",
      });
      void fetchReviews(query);
    } catch {
      pushToast({ title: "Network error", description: "Bulk moderation failed.", tone: "danger" });
    } finally {
      setBulkBusy(false);
    }
  }

  const allOnPageSelected =
    data.items.length > 0 && data.items.every((item) => selectedIds.includes(item.id));

  const columns: AdminTableColumn<AdminReviewListItemDto>[] = [
    ...(canModerate
      ? [
          {
            key: "select",
            header: "",
            width: "2.5rem",
            render: (row: AdminReviewListItemDto) => (
              <input
                type="checkbox"
                aria-label={`Select review by ${row.displayName}`}
                checked={selectedIds.includes(row.id)}
                onChange={(e) => {
                  if (e.target.checked) {
                    setSelectedIds((prev) => Array.from(new Set([...prev, row.id])));
                  } else {
                    setSelectedIds((prev) => prev.filter((id) => id !== row.id));
                  }
                }}
              />
            ),
          } satisfies AdminTableColumn<AdminReviewListItemDto>,
        ]
      : []),
    {
      key: "reviewer",
      header: "Reviewer",
      render: (row) => (
        <div style={{ minWidth: "8.5rem" }}>
          <div style={{ fontWeight: 600, color: "var(--admin-text)" }}>{row.displayName}</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.3rem", marginTop: "0.2rem" }}>
            {row.verifiedPurchase ? (
              <span style={{ fontSize: "0.7rem", fontWeight: 600, color: "var(--admin-success)", display: "inline-flex", alignItems: "center", gap: "0.2rem" }}>
                <ShieldCheck size={12} aria-hidden="true" />
                Verified purchase
              </span>
            ) : null}
            {row.hasOfficialReply ? (
              <span style={{ fontSize: "0.7rem", fontWeight: 600, color: "var(--admin-navy)", display: "inline-flex", alignItems: "center", gap: "0.2rem" }}>
                <MessageSquareText size={12} aria-hidden="true" />
                {row.officialReplyVisible ? "Replied" : "Reply draft"}
              </span>
            ) : null}
          </div>
        </div>
      ),
    },
    {
      key: "product",
      header: "Product",
      render: (row) => {
        const thumbUrl = resolveAdminAssetPreviewUrl(row.product.thumbnailUrl);
        return (
          <div style={{ display: "flex", alignItems: "center", gap: "0.55rem", minWidth: "10rem" }}>
            {thumbUrl ? (
              <Image
                src={thumbUrl}
                alt=""
                width={34}
                height={34}
                unoptimized
                style={{ borderRadius: "6px", objectFit: "cover", border: "1px solid var(--admin-border)", flexShrink: 0 }}
              />
            ) : null}
            <Link
              href={`/products/${encodeURIComponent(row.product.id)}/edit`}
              style={{ fontWeight: 500, color: "var(--admin-navy)", textDecoration: "none", fontSize: "0.84rem" }}
            >
              {row.product.name}
            </Link>
          </div>
        );
      },
    },
    {
      key: "rating",
      header: "Rating",
      sortable: true,
      sortKey: "rating",
      render: (row) => (
        <span className="admin-stars-inline" aria-label={`${row.rating} out of 5 stars`}>
          {[1, 2, 3, 4, 5].map((s) => (
            <Star key={s} size={13} fill={s <= row.rating ? "currentColor" : "none"} aria-hidden="true" />
          ))}
        </span>
      ),
    },
    {
      key: "excerpt",
      header: "Review",
      render: (row) => (
        <div style={{ maxWidth: "15rem" }}>
          {row.title ? (
            <div style={{ fontWeight: 600, fontSize: "0.82rem", marginBottom: "0.1rem", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {row.title}
            </div>
          ) : null}
          <div
            style={{
              fontSize: "0.79rem",
              color: "var(--admin-muted)",
              lineHeight: 1.38,
              display: "-webkit-box",
              WebkitLineClamp: 2,
              WebkitBoxOrient: "vertical",
              overflow: "hidden",
            }}
          >
            {row.bodyExcerpt}
          </div>
        </div>
      ),
    },
    {
      key: "submittedAt",
      header: "Date",
      sortable: true,
      sortKey: "submittedAt",
      render: (row) => <span style={{ whiteSpace: "nowrap", fontSize: "0.82rem" }}>{formatDate(row.submittedAt)}</span>,
    },
    {
      key: "source",
      header: "Source",
      render: (row) => (
        <AdminStatusBadge tone={row.source === "WEBSITE" ? "info" : "neutral"}>
          {row.source}
        </AdminStatusBadge>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (row) => <AdminStatusBadge tone={statusTone(row.status)}>{row.status}</AdminStatusBadge>,
    },
  ];

  return (
    <>
      <AdminPageHeader
        title="Product Reviews"
        description="Inspect submitted reviews, verify moderation queues, and publish official RV Brothers responses without altering original customer content."
        breadcrumbs={[{ label: "Reviews" }]}
      />

      {/* Compact status summary */}
      <div className="admin-stats-strip-6" aria-label="Review counts">
        <div className="admin-stat-tile">
          <span className="admin-stat-label">Total reviews</span>
          <span className="admin-stat-value">{data.stats.total}</span>
        </div>
        <div className="admin-stat-tile">
          <span className="admin-stat-label">Pending moderation</span>
          <span className="admin-stat-value" style={{ color: data.stats.pending > 0 ? "var(--admin-warning)" : undefined }}>
            {data.stats.pending}
          </span>
        </div>
        <div className="admin-stat-tile">
          <span className="admin-stat-label">Published</span>
          <span className="admin-stat-value" style={{ color: "var(--admin-success)" }}>{data.stats.approved}</span>
        </div>
        <div className="admin-stat-tile">
          <span className="admin-stat-label">Hidden</span>
          <span className="admin-stat-value">{data.stats.hidden}</span>
        </div>
        <div className="admin-stat-tile">
          <span className="admin-stat-label">Rejected</span>
          <span className="admin-stat-value">{data.stats.rejected}</span>
        </div>
        <div className="admin-stat-tile">
          <span className="admin-stat-label">Spam</span>
          <span className="admin-stat-value">{data.stats.spam}</span>
        </div>
      </div>

      <AdminSectionPanel flush>
        {/* Status filter tabs */}
        <div role="tablist" aria-label="Review moderation status filter" className="admin-tabs-bar" style={{ padding: "0 1.25rem", marginBottom: 0 }}>
          {STATUS_TABS.map((tab) => {
            const active = query.status === tab.key;
            const tabCount =
              tab.key === ""
                ? data.stats.total
                : tab.key === "PENDING"
                  ? data.stats.pending
                  : tab.key === "APPROVED"
                    ? data.stats.approved
                    : tab.key === "REJECTED"
                      ? data.stats.rejected
                      : tab.key === "HIDDEN"
                        ? data.stats.hidden
                        : data.stats.spam;
            return (
              <button
                key={tab.key || "ALL"}
                type="button"
                role="tab"
                aria-selected={active}
                className="admin-tab-btn"
                onClick={() => applyQuery({ status: tab.key })}
              >
                {tab.label}
                <span style={{ fontSize: "0.75rem", color: "var(--admin-muted)" }}>({tabCount})</span>
              </button>
            );
          })}
        </div>

        {/* Search & filter controls */}
        <div className="admin-toolbar">
          <div className="admin-filter-row">
            <div style={{ flex: "1 1 15rem", minWidth: "12rem" }}>
              <AdminSearchInput
                id="reviews-search"
                value={searchDraft}
                onChange={setSearchDraft}
                placeholder="Search reviewer, title, content, or product…"
                ariaLabel="Search product reviews"
              />
            </div>

            <div className="admin-filter-field">
              <label htmlFor="review-filter-product">Product</label>
              <select
                id="review-filter-product"
                className="admin-input"
                value={query.productId}
                onChange={(e) => applyQuery({ productId: e.target.value })}
              >
                <option value="">All products</option>
                {data.products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="admin-filter-field" style={{ maxWidth: "8.5rem" }}>
              <label htmlFor="review-filter-rating">Rating</label>
              <select
                id="review-filter-rating"
                className="admin-input"
                value={query.rating}
                onChange={(e) => applyQuery({ rating: e.target.value })}
              >
                <option value="">All stars</option>
                <option value="5">5 stars</option>
                <option value="4">4 stars</option>
                <option value="3">3 stars</option>
                <option value="2">2 stars</option>
                <option value="1">1 star</option>
              </select>
            </div>

            <div className="admin-filter-field" style={{ maxWidth: "9.5rem" }}>
              <label htmlFor="review-filter-source">Source</label>
              <select
                id="review-filter-source"
                className="admin-input"
                value={query.source}
                onChange={(e) => applyQuery({ source: e.target.value })}
              >
                <option value="">All sources</option>
                <option value="WEBSITE">Website</option>
                <option value="WOOCOMMERCE">WooCommerce</option>
              </select>
            </div>

            <div className="admin-filter-field" style={{ maxWidth: "9.5rem" }}>
              <AdminDateInput
                id="review-filter-from"
                label="From date"
                value={query.fromDate}
                onChange={(e) => applyQuery({ fromDate: e.target.value })}
                style={{ padding: "0.45rem 0.65rem" }}
              />
            </div>

            <div className="admin-filter-field" style={{ maxWidth: "9.5rem" }}>
              <AdminDateInput
                id="review-filter-to"
                label="To date"
                value={query.toDate}
                onChange={(e) => applyQuery({ toDate: e.target.value })}
                style={{ padding: "0.45rem 0.65rem" }}
              />
            </div>

            <div className="admin-filter-field" style={{ maxWidth: "9.5rem" }}>
              <label htmlFor="review-filter-sort">Sort by</label>
              <select
                id="review-filter-sort"
                className="admin-input"
                value={query.sort}
                onChange={(e) => applyQuery({ sort: e.target.value })}
              >
                <option value="newest">Newest first</option>
                <option value="oldest">Oldest first</option>
                <option value="rating_desc">Highest rating</option>
                <option value="rating_asc">Lowest rating</option>
              </select>
            </div>
          </div>

          {canModerate && data.items.length > 0 ? (
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", width: "100%", gap: "0.5rem", paddingTop: "0.4rem", borderTop: "1px solid var(--admin-border)" }}>
              <label style={{ display: "inline-flex", alignItems: "center", gap: "0.45rem", fontSize: "0.82rem", cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={allOnPageSelected}
                  onChange={(e) => {
                    if (e.target.checked) {
                      setSelectedIds(data.items.map((r) => r.id));
                    } else {
                      setSelectedIds([]);
                    }
                  }}
                />
                Select page ({selectedIds.length} selected)
              </label>

              {selectedIds.length > 0 ? (
                <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem" }}>
                  <AdminButton size="sm" variant="primary" onClick={() => setBulkAction("APPROVE")}>
                    <CheckCircle2 size={14} aria-hidden="true" />
                    Approve selected
                  </AdminButton>
                  <AdminButton size="sm" variant="secondary" onClick={() => setBulkAction("HIDE")}>
                    <EyeOff size={14} aria-hidden="true" />
                    Hide selected
                  </AdminButton>
                  <AdminButton size="sm" variant="secondary" onClick={() => setBulkAction("RESTORE")}>
                    <RotateCcw size={14} aria-hidden="true" />
                    Restore selected
                  </AdminButton>
                  <AdminButton size="sm" variant="destructive" onClick={() => setBulkAction("REJECT")}>
                    <XCircle size={14} aria-hidden="true" />
                    Reject selected
                  </AdminButton>
                  <AdminButton size="sm" variant="destructive" onClick={() => setBulkAction("SPAM")}>
                    <ShieldAlert size={14} aria-hidden="true" />
                    Mark spam
                  </AdminButton>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        <AdminDataTable
          columns={columns}
          rows={data.items}
          rowKey={(r) => r.id}
          caption="Product reviews moderation queue"
          loading={loading}
          error={errorMsg}
          onRetry={() => void fetchReviews(query)}
          sort={
            query.sort === "rating_desc"
              ? { key: "rating", direction: "desc" }
              : query.sort === "rating_asc"
                ? { key: "rating", direction: "asc" }
                : query.sort === "oldest"
                  ? { key: "submittedAt", direction: "asc" }
                  : { key: "submittedAt", direction: "desc" }
          }
          onSortChange={(nextSort) => {
            if (nextSort.key === "rating") {
              applyQuery({ sort: nextSort.direction === "asc" ? "rating_asc" : "rating_desc" });
            } else {
              applyQuery({ sort: nextSort.direction === "asc" ? "oldest" : "newest" });
            }
          }}
          emptyTitle="No matching reviews"
          emptyDescription="Try clearing status tabs, date bounds, or product filters."
          renderRowActions={(row) => (
            <div style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem" }}>
              <AdminButton
                size="sm"
                variant="secondary"
                onClick={() => setInspectedReviewId(row.id)}
              >
                <Eye size={14} aria-hidden="true" />
                Inspect
              </AdminButton>
              {canModerate && row.status === "PENDING" ? (
                <AdminButton
                  size="sm"
                  variant="primary"
                  onClick={() => void handleQuickModeration(row, "APPROVE")}
                >
                  Approve
                </AdminButton>
              ) : null}
              {canModerate && row.status === "APPROVED" ? (
                <AdminButton
                  size="sm"
                  variant="ghost"
                  onClick={() => setQuickConfirm({ item: row, action: "HIDE" })}
                >
                  Hide
                </AdminButton>
              ) : null}
              {canModerate && row.status === "HIDDEN" ? (
                <AdminButton
                  size="sm"
                  variant="secondary"
                  onClick={() => void handleQuickModeration(row, "RESTORE")}
                >
                  Restore
                </AdminButton>
              ) : null}
            </div>
          )}
          pagination={{
            page: data.pagination.page,
            pageSize: data.pagination.limit,
            totalItems: data.pagination.total,
            onPageChange: (nextPage) => applyQuery({ page: nextPage }),
            onPageSizeChange: (nextLimit) => applyQuery({ limit: nextLimit, page: 1 }),
          }}
        />
      </AdminSectionPanel>

      <ReviewDetailPanel
        key={inspectedReviewId ?? "none"}
        open={inspectedReviewId !== null}
        reviewId={inspectedReviewId}
        canModerate={canModerate}
        includeFixtures={includeFixtures}
        onClose={() => setInspectedReviewId(null)}
        onUpdated={() => void fetchReviews(query)}
      />

      <AdminConfirmationDialog
        open={quickConfirm !== null}
        onClose={() => setQuickConfirm(null)}
        onConfirm={() => quickConfirm && void handleQuickModeration(quickConfirm.item, quickConfirm.action)}
        title="Hide approved review?"
        message={
          quickConfirm
            ? `Hide review by "${quickConfirm.item.displayName}" from public product pages and recalculate ratings?`
            : ""
        }
        confirmLabel="Hide review"
        loading={quickBusy}
      />

      <AdminModalDialog
        open={bulkAction !== null}
        onClose={() => {
          setBulkAction(null);
          setBulkReason("");
        }}
        title={`Bulk moderation (${selectedIds.length} selected)`}
        description="Each selected review is validated independently for eligible status transitions."
        size="sm"
        footer={
          <>
            <AdminButton variant="secondary" size="sm" onClick={() => setBulkAction(null)} disabled={bulkBusy}>
              Cancel
            </AdminButton>
            <AdminButton
              variant={bulkAction === "REJECT" || bulkAction === "SPAM" ? "destructive" : "primary"}
              size="sm"
              loading={bulkBusy}
              onClick={() => void handleBulkExecute()}
            >
              Confirm bulk action
            </AdminButton>
          </>
        }
      >
        <AdminTextarea
          id="bulk-moderation-reason"
          label={bulkAction === "REJECT" || bulkAction === "SPAM" ? "Internal reason (required)" : "Internal reason (optional)"}
          rows={3}
          maxLength={adminReviewLimits.moderationReasonMax}
          value={bulkReason}
          onChange={(e) => setBulkReason(e.target.value)}
          placeholder="Document the moderation rationale for audit records…"
        />
      </AdminModalDialog>
    </>
  );
}
