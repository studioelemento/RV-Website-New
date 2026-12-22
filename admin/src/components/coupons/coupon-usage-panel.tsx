"use client";

import type { AdminCouponUsageReportDto } from "@shared/admin-coupons";
import { formatCouponStatusLabel } from "@shared/admin-coupons";
import { Info } from "lucide-react";
import { useEffect, useState } from "react";
import { AdminSidePanel, AdminStatusBadge } from "@/components/ui";

type CouponUsagePanelProps = {
  open: boolean;
  couponId: string | null;
  includeFixtures: boolean;
  onClose: () => void;
};

function statusTone(status: AdminCouponUsageReportDto["coupon"]["effectiveStatus"]) {
  if (status === "ACTIVE") return "success";
  if (status === "SCHEDULED" || status === "DRAFT") return "info";
  if (status === "USAGE_LIMIT_REACHED" || status === "EXPIRED") return "warning";
  return "neutral";
}

function redemptionTone(status: "APPLIED" | "REDEEMED" | "RELEASED") {
  if (status === "REDEEMED") return "success";
  if (status === "APPLIED") return "warning";
  return "neutral";
}

const dateFmt = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Kolkata",
});

function fmtIst(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : `${dateFmt.format(d)} IST`;
}

export function CouponUsagePanel({
  open,
  couponId,
  includeFixtures,
  onClose,
}: CouponUsagePanelProps) {
  const [report, setReport] = useState<AdminCouponUsageReportDto | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !couponId) {
      return;
    }

    let cancelled = false;
    async function load() {
      setLoading(true);
      setErrorMsg(null);
      try {
        const qs = includeFixtures ? "?report=1&fixturePreview=1" : "?report=1";
        const res = await fetch(`/api/coupons/${encodeURIComponent(couponId!)}${qs}`, {
          cache: "no-store",
        });
        const payload = await res.json();
        if (cancelled) return;
        if (!res.ok || payload?.ok !== true || !payload.data) {
          setErrorMsg(payload?.error?.message || "Could not load coupon usage report.");
          return;
        }
        setReport(payload.data as AdminCouponUsageReportDto);
      } catch {
        if (!cancelled) setErrorMsg("Unable to load coupon usage details.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [open, couponId, includeFixtures]);

  return (
    <AdminSidePanel
      open={open}
      onClose={onClose}
      title={report ? `Coupon Report: ${report.coupon.code}` : "Coupon Usage & Details"}
      description={
        report
          ? `${report.coupon.discountType === "FIXED" ? `₹${report.coupon.discountValue} flat` : `${report.coupon.discountValue}% off`} · ${formatCouponStatusLabel(report.coupon.effectiveStatus)}`
          : "Loading usage summary"
      }
    >
      {loading ? (
        <p style={{ margin: 0, color: "var(--admin-muted)", fontSize: "0.9rem" }}>Loading report…</p>
      ) : errorMsg || !report ? (
        <p role="alert" style={{ margin: 0, color: "var(--admin-danger)", fontSize: "0.9rem" }}>
          {errorMsg || "Select a coupon to inspect usage details."}
        </p>
      ) : (
        <div className="admin-detail-grid">
          <section className="admin-detail-section">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem", marginBottom: "0.6rem" }}>
              <h3 style={{ margin: 0 }}>Configuration Summary</h3>
              <AdminStatusBadge tone={statusTone(report.coupon.effectiveStatus)}>
                {formatCouponStatusLabel(report.coupon.effectiveStatus)}
              </AdminStatusBadge>
            </div>
            <dl style={{ margin: 0, display: "grid", gap: "0.4rem", fontSize: "0.84rem" }}>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <dt style={{ color: "var(--admin-muted)" }}>Discount</dt>
                <dd style={{ margin: 0, fontWeight: 600 }}>
                  {report.coupon.discountType === "FIXED"
                    ? `₹${report.coupon.discountValue}`
                    : `${report.coupon.discountValue}%`}
                  {report.coupon.maxDiscountInr ? ` (cap ₹${report.coupon.maxDiscountInr})` : ""}
                </dd>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <dt style={{ color: "var(--admin-muted)" }}>Minimum eligible order</dt>
                <dd style={{ margin: 0 }}>
                  {report.coupon.minPurchaseInr ? `₹${report.coupon.minPurchaseInr}` : "None"}
                </dd>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <dt style={{ color: "var(--admin-muted)" }}>Eligibility scope</dt>
                <dd style={{ margin: 0 }}>
                  {report.coupon.scope === "ALL"
                    ? "All eligible products"
                    : report.coupon.scope === "SELECTED_PRODUCTS"
                      ? report.coupon.products.map((p) => p.label).join(", ")
                      : report.coupon.categories.map((c) => c.label).join(", ")}
                </dd>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <dt style={{ color: "var(--admin-muted)" }}>Per-customer limit</dt>
                <dd style={{ margin: 0 }}>
                  {report.summary.perCustomerUsageLimit ?? "Unlimited"}
                </dd>
              </div>
            </dl>
          </section>

          <section className="admin-detail-section">
            <h3>Usage &amp; Confirmed Discount Totals</h3>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "0.65rem", fontSize: "0.84rem" }}>
              <div>
                <div style={{ color: "var(--admin-muted)", fontSize: "0.75rem" }}>Completed Redemptions</div>
                <div style={{ fontWeight: 700, fontSize: "1.1rem", color: "var(--admin-success)" }}>
                  {report.summary.completedCount}
                </div>
              </div>
              <div>
                <div style={{ color: "var(--admin-muted)", fontSize: "0.75rem" }}>Reserved (Pending Payment)</div>
                <div style={{ fontWeight: 700, fontSize: "1.1rem", color: "var(--admin-warning)" }}>
                  {report.summary.reservedCount}
                </div>
              </div>
              <div>
                <div style={{ color: "var(--admin-muted)", fontSize: "0.75rem" }}>Released / Expired Holds</div>
                <div style={{ fontWeight: 700, fontSize: "1.1rem" }}>{report.summary.releasedCount}</div>
              </div>
              <div>
                <div style={{ color: "var(--admin-muted)", fontSize: "0.75rem" }}>Remaining Available</div>
                <div style={{ fontWeight: 700, fontSize: "1.1rem", color: "var(--admin-navy)" }}>
                  {report.summary.remainingAvailableUsage ?? "Unlimited"}
                </div>
              </div>
              <div>
                <div style={{ color: "var(--admin-muted)", fontSize: "0.75rem" }}>Confirmed Discount Total</div>
                <div style={{ fontWeight: 700 }}>₹{report.summary.confirmedDiscountTotalInr}</div>
              </div>
              <div>
                <div style={{ color: "var(--admin-muted)", fontSize: "0.75rem" }}>Reserved Hold Discount</div>
                <div style={{ fontWeight: 700 }}>₹{report.summary.reservedDiscountTotalInr}</div>
              </div>
            </div>
          </section>

          <section className="admin-detail-section">
            <h3>Redemption History ({report.redemptions.length})</h3>
            {report.redemptions.length === 0 ? (
              <p style={{ margin: 0, fontSize: "0.84rem", color: "var(--admin-muted)" }}>
                No orders have used this coupon yet.
              </p>
            ) : (
              <ul className="admin-timeline-list">
                {report.redemptions.map((r) => (
                  <li key={r.id} className="admin-timeline-item">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem" }}>
                      <strong>{r.orderReference}</strong>
                      <AdminStatusBadge tone={redemptionTone(r.redemptionStatus)}>
                        {r.redemptionStatus}
                      </AdminStatusBadge>
                    </div>
                    <div style={{ fontSize: "0.82rem", marginTop: "0.15rem" }}>
                      Discount: <strong>₹{r.discountAmountInr}</strong> · Order: {r.orderStatus} ({r.paymentStatus})
                    </div>
                    <div style={{ fontSize: "0.76rem", color: "var(--admin-muted)", marginTop: "0.15rem" }}>
                      {r.customerLabel}
                      {r.customerEmailMasked ? ` (${r.customerEmailMasked})` : ""} · {fmtIst(r.createdAt)}
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <p style={{ margin: "0.75rem 0 0", fontSize: "0.76rem", color: "var(--admin-muted)", display: "flex", gap: "0.35rem", alignItems: "flex-start" }}>
              <Info size={14} aria-hidden="true" style={{ flexShrink: 0, marginTop: "0.1rem" }} />
              <span>{report.orderNavigationLimitation}</span>
            </p>
          </section>
        </div>
      )}
    </AdminSidePanel>
  );
}
