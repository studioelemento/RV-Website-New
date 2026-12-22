"use client";

import {
  ALLOWED_REVIEW_MODERATION_ACTIONS,
  adminReviewLimits,
  type AdminReviewDetailDto,
  type AdminReviewModerationAction,
} from "@shared/admin-reviews";
import {
  CheckCircle2,
  EyeOff,
  History,
  Mail,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Star,
  XCircle,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  AdminButton,
  AdminConfirmationDialog,
  AdminSidePanel,
  AdminStatusBadge,
  AdminTextarea,
  useAdminToast,
} from "@/components/ui";
import { resolveAdminAssetPreviewUrl } from "@/lib/catalogue-media-url";

type ReviewDetailPanelProps = {
  open: boolean;
  reviewId: string | null;
  canModerate: boolean;
  includeFixtures: boolean;
  onClose: () => void;
  onUpdated: () => void;
};

function reviewStatusTone(status: AdminReviewDetailDto["status"]) {
  if (status === "APPROVED") return "success";
  if (status === "PENDING") return "warning";
  if (status === "REJECTED" || status === "SPAM") return "danger";
  return "neutral";
}

function actionLabel(action: AdminReviewModerationAction): string {
  switch (action) {
    case "APPROVE":
      return "Approve review";
    case "REJECT":
      return "Reject review";
    case "HIDE":
      return "Hide review";
    case "RESTORE":
      return "Restore to approved";
    case "SPAM":
      return "Mark as spam";
    case "RETURN_TO_PENDING":
      return "Return to pending";
  }
}

const dateTimeFmt = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Kolkata",
});

function fmtIst(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : `${dateTimeFmt.format(d)} IST`;
}

export function ReviewDetailPanel({
  open,
  reviewId,
  canModerate,
  includeFixtures,
  onClose,
  onUpdated,
}: ReviewDetailPanelProps) {
  const { pushToast } = useAdminToast();
  const [detail, setDetail] = useState<AdminReviewDetailDto | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [reason, setReason] = useState("");
  const [pendingAction, setPendingAction] = useState<AdminReviewModerationAction | null>(null);
  const [submittingModeration, setSubmittingModeration] = useState(false);

  const [replyBody, setReplyBody] = useState("");
  const [savingReply, setSavingReply] = useState(false);
  const [confirmReplyVis, setConfirmReplyVis] = useState<boolean | null>(null);

  useEffect(() => {
    if (!open || !reviewId) {
      return;
    }

    let cancelled = false;
    async function load() {
      setLoading(true);
      setErrorMsg(null);
      try {
        const qs = includeFixtures ? "?fixturePreview=1" : "";
        const res = await fetch(`/api/reviews/${encodeURIComponent(reviewId!)}${qs}`, {
          cache: "no-store",
        });
        const payload = await res.json();
        if (cancelled) return;
        if (!res.ok || payload?.ok !== true || !payload.data) {
          setErrorMsg(payload?.error?.message || "Could not load review details.");
          setDetail(null);
          return;
        }
        const loaded = payload.data as AdminReviewDetailDto;
        setDetail(loaded);
        setReason("");
        setReplyBody(loaded.reply?.body ?? "");
      } catch {
        if (!cancelled) {
          setErrorMsg("Unable to load review details right now.");
          setDetail(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [open, reviewId, includeFixtures]);

  async function executeModeration(action: AdminReviewModerationAction) {
    if (!detail) return;
    setSubmittingModeration(true);
    try {
      const res = await fetch(`/api/reviews/${encodeURIComponent(detail.id)}/moderate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, reason: reason.trim() || null }),
      });
      const payload = await res.json();
      if (!res.ok || payload?.ok !== true || !payload.data) {
        pushToast({
          title: "Moderation failed",
          description: payload?.error?.message || "Could not update review status.",
          tone: "danger",
        });
        return;
      }
      setDetail(payload.data as AdminReviewDetailDto);
      setReason("");
      setPendingAction(null);
      pushToast({
        title: "Review updated",
        description: `${actionLabel(action)} saved.`,
        tone: "success",
      });
      onUpdated();
    } catch {
      pushToast({
        title: "Network error",
        description: "Failed to submit moderation update.",
        tone: "danger",
      });
    } finally {
      setSubmittingModeration(false);
    }
  }

  async function handleSaveReply(publish: boolean) {
    if (!detail) return;
    setSavingReply(true);
    try {
      const res = await fetch(`/api/reviews/${encodeURIComponent(detail.id)}/reply`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: replyBody, publish }),
      });
      const payload = await res.json();
      if (!res.ok || payload?.ok !== true || !payload.data) {
        pushToast({
          title: "Could not save response",
          description: payload?.error?.message || "Review the response text and try again.",
          tone: "danger",
        });
        return;
      }
      const next = payload.data as AdminReviewDetailDto;
      setDetail(next);
      setReplyBody(next.reply?.body ?? "");
      pushToast({
        title: publish ? "Official response published" : "Official response saved",
        description: publish
          ? "Visible on public product page when review status is Approved."
          : "Saved as unpublished draft response.",
        tone: "success",
      });
      onUpdated();
    } catch {
      pushToast({
        title: "Network error",
        description: "Could not save official response.",
        tone: "danger",
      });
    } finally {
      setSavingReply(false);
    }
  }

  async function handleToggleReplyVisibility(visible: boolean) {
    if (!detail) return;
    setSavingReply(true);
    try {
      const res = await fetch(`/api/reviews/${encodeURIComponent(detail.id)}/reply`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visible }),
      });
      const payload = await res.json();
      if (!res.ok || payload?.ok !== true || !payload.data) {
        pushToast({
          title: "Update failed",
          description: payload?.error?.message || "Could not change official response visibility.",
          tone: "danger",
        });
        return;
      }
      setDetail(payload.data as AdminReviewDetailDto);
      setConfirmReplyVis(null);
      pushToast({
        title: visible ? "Response published" : "Response unpublished",
        description: visible
          ? "Official response will display on the product page while review is Approved."
          : "Official response has been withdrawn from public display.",
        tone: "success",
      });
      onUpdated();
    } catch {
      pushToast({
        title: "Network error",
        description: "Could not update response visibility.",
        tone: "danger",
      });
    } finally {
      setSavingReply(false);
    }
  }

  const allowedActions = detail ? ALLOWED_REVIEW_MODERATION_ACTIONS[detail.status] : [];

  return (
    <>
      <AdminSidePanel
        open={open}
        onClose={onClose}
        title={detail ? `Review by ${detail.displayName}` : "Review inspection"}
        description={detail ? `${detail.product.name} · ${detail.source}` : "Loading review details"}
      >
        {loading ? (
          <p style={{ margin: 0, color: "var(--admin-muted)", fontSize: "0.9rem" }}>
            Loading full review inspection…
          </p>
        ) : errorMsg || !detail ? (
          <p role="alert" style={{ margin: 0, color: "var(--admin-danger)", fontSize: "0.9rem" }}>
            {errorMsg || "Select a review to inspect."}
          </p>
        ) : (
          <div className="admin-detail-grid">
            {/* Customer review content — strictly read-only */}
            <section className="admin-detail-section">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem", marginBottom: "0.5rem" }}>
                <span className="admin-stars-inline" aria-label={`${detail.rating} out of 5 stars`}>
                  {[1, 2, 3, 4, 5].map((s) => (
                    <Star
                      key={s}
                      size={15}
                      fill={s <= detail.rating ? "currentColor" : "none"}
                      aria-hidden="true"
                    />
                  ))}
                  <strong style={{ marginLeft: "0.3rem", color: "var(--admin-text)", fontSize: "0.84rem" }}>
                    {detail.rating} / 5
                  </strong>
                </span>
                <AdminStatusBadge tone={reviewStatusTone(detail.status)}>
                  {detail.status}
                </AdminStatusBadge>
              </div>

              {detail.title ? (
                <h4 style={{ margin: "0 0 0.35rem", fontSize: "0.95rem", color: "var(--admin-navy)" }}>
                  {detail.title}
                </h4>
              ) : null}
              <p style={{ margin: 0, fontSize: "0.88rem", lineHeight: 1.6, whiteSpace: "pre-line", color: "var(--admin-text)" }}>
                {detail.body}
              </p>
              <p style={{ margin: "0.55rem 0 0", fontSize: "0.75rem", color: "var(--admin-muted)" }}>
                Original customer text and star rating are immutable during moderation.
              </p>

              {detail.images.length > 0 ? (
                <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", marginTop: "0.65rem" }}>
                  {detail.images.map((img) => {
                    const previewUrl = resolveAdminAssetPreviewUrl(img.url);
                    return previewUrl ? (
                      <Image
                        key={img.url}
                        src={previewUrl}
                        alt={img.alt}
                        width={64}
                        height={64}
                        unoptimized
                        style={{ objectFit: "cover", borderRadius: "8px", border: "1px solid var(--admin-border)" }}
                      />
                    ) : null;
                  })}
                </div>
              ) : null}
            </section>

            {/* Authorized private reviewer & product metadata */}
            <section className="admin-detail-section">
              <h3>Reviewer &amp; Purchase Evidence</h3>
              <dl style={{ margin: 0, display: "grid", gap: "0.45rem", fontSize: "0.84rem" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: "0.75rem" }}>
                  <dt style={{ color: "var(--admin-muted)" }}>Display name</dt>
                  <dd style={{ margin: 0, fontWeight: 600 }}>{detail.displayName}</dd>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", gap: "0.75rem" }}>
                  <dt style={{ color: "var(--admin-muted)", display: "inline-flex", alignItems: "center", gap: "0.3rem" }}>
                    <Mail size={13} aria-hidden="true" />
                    Private email
                  </dt>
                  <dd style={{ margin: 0, fontWeight: 500, wordBreak: "break-all" }}>
                    {detail.email ? `${detail.email} (Admin-only)` : "Not recorded"}
                  </dd>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", gap: "0.75rem" }}>
                  <dt style={{ color: "var(--admin-muted)" }}>Product</dt>
                  <dd style={{ margin: 0 }}>
                    <Link
                      href={`/products/${encodeURIComponent(detail.product.id)}/edit`}
                      style={{ color: "var(--admin-navy)", fontWeight: 600, textDecoration: "underline" }}
                    >
                      {detail.product.name}
                    </Link>
                  </dd>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", gap: "0.75rem" }}>
                  <dt style={{ color: "var(--admin-muted)" }}>Source / Legacy ID</dt>
                  <dd style={{ margin: 0 }}>
                    {detail.source}
                    {detail.legacyId ? ` (#${detail.legacyId})` : ""}
                  </dd>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", gap: "0.75rem" }}>
                  <dt style={{ color: "var(--admin-muted)" }}>Submitted</dt>
                  <dd style={{ margin: 0 }}>{fmtIst(detail.originalPublishedAt ?? detail.createdAt)}</dd>
                </div>
                {detail.privacyPolicyVersion ? (
                  <div style={{ display: "flex", justifyContent: "space-between", gap: "0.75rem" }}>
                    <dt style={{ color: "var(--admin-muted)" }}>Privacy consent</dt>
                    <dd style={{ margin: 0 }}>{detail.privacyPolicyVersion}</dd>
                  </div>
                ) : null}
                <div style={{ marginTop: "0.25rem", paddingTop: "0.45rem", borderTop: "1px solid var(--admin-border)" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", fontWeight: 600, color: detail.verifiedPurchase.verified ? "var(--admin-success)" : "var(--admin-muted)" }}>
                    <ShieldCheck size={15} aria-hidden="true" />
                    {detail.verifiedPurchase.verified ? "Verified Purchase Match" : "No Verified Purchase Match"}
                  </div>
                  <p style={{ margin: "0.2rem 0 0", fontSize: "0.8rem", color: "var(--admin-muted)" }}>
                    {detail.verifiedPurchase.note}
                  </p>
                </div>
              </dl>
            </section>

            {/* Moderation controls */}
            {canModerate ? (
              <section className="admin-detail-section">
                <h3>Moderation Decision</h3>
                <AdminTextarea
                  id="review-moderation-reason"
                  label="Internal moderation note (optional except Reject / Spam)"
                  rows={2}
                  maxLength={adminReviewLimits.moderationReasonMax}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Enter reason recorded in Moderation History (never public)…"
                />

                <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", marginTop: "0.75rem" }}>
                  {allowedActions.map((act) => {
                    const isConsequential = act !== "APPROVE" && act !== "RESTORE";
                    const variant =
                      act === "APPROVE" || act === "RESTORE"
                        ? "primary"
                        : act === "REJECT" || act === "SPAM"
                          ? "destructive"
                          : "secondary";
                    return (
                      <AdminButton
                        key={act}
                        size="sm"
                        variant={variant}
                        disabled={submittingModeration}
                        onClick={() => {
                          if ((act === "REJECT" || act === "SPAM") && !reason.trim()) {
                            pushToast({
                              title: "Reason required",
                              description: "Add an internal reason before rejecting or marking as spam.",
                              tone: "warning",
                            });
                            return;
                          }
                          if (isConsequential) {
                            setPendingAction(act);
                          } else {
                            void executeModeration(act);
                          }
                        }}
                      >
                        {act === "APPROVE" || act === "RESTORE" ? <CheckCircle2 size={14} aria-hidden="true" /> : null}
                        {act === "REJECT" ? <XCircle size={14} aria-hidden="true" /> : null}
                        {act === "HIDE" ? <EyeOff size={14} aria-hidden="true" /> : null}
                        {act === "SPAM" ? <ShieldAlert size={14} aria-hidden="true" /> : null}
                        {act === "RETURN_TO_PENDING" ? <RotateCcw size={14} aria-hidden="true" /> : null}
                        {actionLabel(act)}
                      </AdminButton>
                    );
                  })}
                </div>
              </section>
            ) : null}

            {/* Official RV Brothers Response */}
            <section className="admin-detail-section">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.45rem" }}>
                <h3 style={{ margin: 0 }}>Official Response</h3>
                {detail.reply ? (
                  <AdminStatusBadge tone={detail.reply.visible ? "success" : "neutral"}>
                    {detail.reply.visible ? "Published" : "Unpublished"}
                  </AdminStatusBadge>
                ) : (
                  <AdminStatusBadge tone="neutral">No response yet</AdminStatusBadge>
                )}
              </div>

              <p style={{ margin: "0 0 0.6rem", fontSize: "0.8rem", color: "var(--admin-muted)" }}>
                Displayed publicly as <strong>&ldquo;Response from RV Brothers&rdquo;</strong> only when both the response is published and the review status is <strong>Approved</strong>.
              </p>

              {detail.status !== "APPROVED" ? (
                <p style={{ margin: "0 0 0.6rem", fontSize: "0.78rem", padding: "0.45rem 0.6rem", borderRadius: "6px", background: "#fef3c7", color: "#92400e" }}>
                  This review is currently <strong>{detail.status}</strong>. Public customers will not see the review or response until the review is Approved.
                </p>
              ) : null}

              {canModerate ? (
                <>
                  <AdminTextarea
                    id="official-review-reply-body"
                    label="Response text"
                    rows={3}
                    maxLength={adminReviewLimits.replyBodyMax}
                    value={replyBody}
                    onChange={(e) => setReplyBody(e.target.value)}
                    placeholder="Write an official company clarification or thank-you message…"
                  />
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", marginTop: "0.65rem" }}>
                    <AdminButton
                      size="sm"
                      variant="primary"
                      loading={savingReply}
                      disabled={detail.status === "SPAM"}
                      onClick={() => void handleSaveReply(true)}
                    >
                      {detail.reply ? "Save & Publish Response" : "Publish Response"}
                    </AdminButton>
                    <AdminButton
                      size="sm"
                      variant="secondary"
                      loading={savingReply}
                      disabled={detail.status === "SPAM"}
                      onClick={() => void handleSaveReply(false)}
                    >
                      Save Draft Response
                    </AdminButton>
                    {detail.reply ? (
                      detail.reply.visible ? (
                        <AdminButton
                          size="sm"
                          variant="ghost"
                          disabled={savingReply}
                          onClick={() => setConfirmReplyVis(false)}
                        >
                          Unpublish Response
                        </AdminButton>
                      ) : (
                        <AdminButton
                          size="sm"
                          variant="ghost"
                          disabled={savingReply}
                          onClick={() => setConfirmReplyVis(true)}
                        >
                          Publish Existing
                        </AdminButton>
                      )
                    ) : null}
                  </div>
                </>
              ) : (
                <p style={{ margin: 0, fontSize: "0.86rem" }}>
                  {detail.reply?.body || "No official response recorded."}
                </p>
              )}

              {detail.reply && detail.reply.histories.length > 0 ? (
                <div style={{ marginTop: "0.85rem", paddingTop: "0.65rem", borderTop: "1px solid var(--admin-border)" }}>
                  <p style={{ margin: "0 0 0.45rem", fontSize: "0.76rem", fontWeight: 700, color: "var(--admin-muted)", display: "inline-flex", alignItems: "center", gap: "0.3rem" }}>
                    <History size={13} aria-hidden="true" />
                    Response Audit Trail ({detail.reply.histories.length})
                  </p>
                  <ul className="admin-timeline-list">
                    {detail.reply.histories.map((rh) => (
                      <li key={rh.id} className="admin-timeline-item">
                        <div style={{ fontWeight: 600 }}>
                          {rh.action} · {rh.visible ? "Visible" : "Hidden"}
                        </div>
                        <div style={{ fontSize: "0.75rem", color: "var(--admin-muted)" }}>
                          {rh.actorEmail || "System"} · {fmtIst(rh.changedAt)}
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </section>

            {/* Moderation History */}
            <section className="admin-detail-section">
              <h3>Moderation History ({detail.moderationHistory.length})</h3>
              {detail.moderationHistory.length === 0 ? (
                <p style={{ margin: 0, fontSize: "0.82rem", color: "var(--admin-muted)" }}>
                  No moderation events recorded yet.
                </p>
              ) : (
                <ul className="admin-timeline-list">
                  {detail.moderationHistory.map((h) => (
                    <li key={h.id} className="admin-timeline-item">
                      <div style={{ fontWeight: 600 }}>
                        {h.previousStatus ? `${h.previousStatus} → ` : ""}
                        {h.status}
                      </div>
                      {h.reason ? (
                        <div style={{ marginTop: "0.15rem", fontSize: "0.8rem" }}>{h.reason}</div>
                      ) : null}
                      <div style={{ fontSize: "0.75rem", color: "var(--admin-muted)", marginTop: "0.15rem" }}>
                        {h.actorEmail || "System / Legacy import"} · {fmtIst(h.changedAt)}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}
      </AdminSidePanel>

      <AdminConfirmationDialog
        open={pendingAction !== null}
        onClose={() => setPendingAction(null)}
        onConfirm={() => pendingAction && void executeModeration(pendingAction)}
        title={pendingAction ? actionLabel(pendingAction) : "Confirm moderation"}
        message={
          pendingAction === "HIDE"
            ? "Hide this review from the public product page and recalculate public ratings?"
            : pendingAction === "REJECT"
              ? "Reject this review? It will remain hidden from public pages and excluded from product ratings."
              : pendingAction === "SPAM"
                ? "Classify this review as spam? It will be hidden from customers and logged in moderation history."
                : "Return this review to Pending status and remove it from public ratings until re-approved?"
        }
        confirmLabel={pendingAction ? actionLabel(pendingAction) : "Confirm"}
        confirmTone={pendingAction === "REJECT" || pendingAction === "SPAM" ? "destructive" : "primary"}
        loading={submittingModeration}
      />

      <AdminConfirmationDialog
        open={confirmReplyVis !== null}
        onClose={() => setConfirmReplyVis(null)}
        onConfirm={() => confirmReplyVis !== null && void handleToggleReplyVisibility(confirmReplyVis)}
        title={confirmReplyVis ? "Publish official response?" : "Withdraw official response?"}
        message={
          confirmReplyVis
            ? "Publish \"Response from RV Brothers\" for public display alongside this review (when Approved)?"
            : "Unpublish and hide this official company response from public view?"
        }
        confirmLabel={confirmReplyVis ? "Publish" : "Unpublish"}
        loading={savingReply}
      />
    </>
  );
}
