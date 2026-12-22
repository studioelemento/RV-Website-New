"use client";

import type {
  DashboardGranularity,
  DashboardOrderStatusSliceDto,
  DashboardSalesBucketDto,
} from "@shared/admin-dashboard";
import { BarChart3, PieChart } from "lucide-react";
import { useMemo, useState } from "react";
import { AdminEmptyState, AdminStatusBadge } from "@/components/ui";

export function formatInr(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

const SLICE_COLORS: Record<string, string> = {
  awaiting_payment: "#D97706",
  confirmed_processing: "#294B60",
  packed: "#4F6D82",
  shipped: "#102B3F",
  delivered: "#16835F",
  cancelled: "#B91C1C",
  returned: "#64748B",
};

type SalesAnalyticsChartProps = {
  buckets: readonly DashboardSalesBucketDto[];
  granularity: DashboardGranularity;
  canViewRevenue: boolean;
  canViewVolume: boolean;
  netRevenueCalculable: boolean;
  partialRefundOrderCount: number;
};

export function SalesAnalyticsChart({
  buckets,
  granularity,
  canViewRevenue,
  canViewVolume,
  netRevenueCalculable,
  partialRefundOrderCount,
}: SalesAnalyticsChartProps) {
  const [metric, setMetric] = useState<"revenue" | "volume">(
    canViewRevenue ? "revenue" : "volume",
  );
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const activeMetric =
    metric === "revenue" && canViewRevenue
      ? "revenue"
      : canViewVolume
        ? "volume"
        : "revenue";

  const values = useMemo(
    () =>
      buckets.map((b) => (activeMetric === "revenue" ? (b.revenueInr ?? 0) : b.orderCount)),
    [buckets, activeMetric],
  );

  const totalValue = useMemo(
    () => values.reduce((acc, v) => acc + v, 0),
    [values],
  );

  const maxValue = useMemo(() => {
    const raw = Math.max(0, ...values);
    return raw > 0 ? raw : 1;
  }, [values]);

  const activeBucket = hoveredIdx !== null ? buckets[hoveredIdx] ?? null : null;

  const granularityLabel =
    granularity === "daily" ? "Daily" : granularity === "weekly" ? "Weekly" : "Monthly";

  const svgWidth = 680;
  const svgHeight = 230;
  const padLeft = 56;
  const padRight = 14;
  const padTop = 18;
  const padBottom = 34;
  const plotW = svgWidth - padLeft - padRight;
  const plotH = svgHeight - padTop - padBottom;
  const count = Math.max(1, buckets.length);
  const stepX = plotW / count;
  const barW = Math.max(4, Math.min(28, stepX * 0.62));
  const labelStride = count > 18 ? Math.ceil(count / 8) : count > 10 ? 2 : 1;

  return (
    <div>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "0.75rem",
          marginBottom: "0.9rem",
        }}
      >
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "0.55rem" }}>
          <AdminStatusBadge tone="info">{granularityLabel} interval</AdminStatusBadge>
          <span style={{ fontSize: "0.84rem", color: "var(--admin-muted)", fontVariantNumeric: "tabular-nums" }}>
            Period total:{" "}
            <strong style={{ color: activeMetric === "revenue" && !netRevenueCalculable ? "var(--admin-warning)" : "var(--admin-navy)" }}>
              {activeMetric === "revenue"
                ? netRevenueCalculable
                  ? formatInr(totalValue)
                  : `Unavailable (${partialRefundOrderCount} partial refund${partialRefundOrderCount === 1 ? "" : "s"})`
                : `${totalValue} orders`}
            </strong>
          </span>
        </div>

        {canViewRevenue && canViewVolume ? (
          <div role="group" aria-label="Sales chart metric" style={{ display: "inline-flex", border: "1px solid var(--admin-border)", borderRadius: "8px", overflow: "hidden" }}>
            <button
              type="button"
              onClick={() => setMetric("revenue")}
              style={{
                border: 0,
                padding: "0.35rem 0.75rem",
                fontSize: "0.8rem",
                fontWeight: 600,
                cursor: "pointer",
                background: activeMetric === "revenue" ? "var(--admin-navy)" : "var(--admin-surface)",
                color: activeMetric === "revenue" ? "#ffffff" : "var(--admin-muted)",
              }}
            >
              Revenue
            </button>
            <button
              type="button"
              onClick={() => setMetric("volume")}
              style={{
                border: 0,
                padding: "0.35rem 0.75rem",
                fontSize: "0.8rem",
                fontWeight: 600,
                cursor: "pointer",
                background: activeMetric === "volume" ? "var(--admin-navy)" : "var(--admin-surface)",
                color: activeMetric === "volume" ? "#ffffff" : "var(--admin-muted)",
              }}
            >
              Order volume
            </button>
          </div>
        ) : null}
      </div>

      {activeMetric === "revenue" && !netRevenueCalculable ? (
        <AdminEmptyState
          icon={<BarChart3 size={20} />}
          title="Net revenue chart unavailable for this period"
          description={`${partialRefundOrderCount} partially refunded order${partialRefundOrderCount === 1 ? " lacks an exact refund amount" : "s lack exact refund amounts"} until Phases 9–10. Switch to Order volume or filter outside the partial refund period.`}
        />
      ) : totalValue === 0 ? (
        <AdminEmptyState
          icon={<BarChart3 size={20} />}
          title="No verified sales activity in this period"
          description="Paid revenue and order volume will appear here once customer orders are recorded."
        />
      ) : (
        <figure style={{ margin: 0 }}>
          <div style={{ minHeight: "1.5rem", marginBottom: "0.35rem", fontSize: "0.82rem", color: "var(--admin-navy)", fontWeight: 600 }}>
            {activeBucket ? (
              <span>
                {activeBucket.label}:{" "}
                {activeMetric === "revenue"
                  ? activeBucket.revenueInr !== null
                    ? formatInr(activeBucket.revenueInr)
                    : "Unavailable (partial refund)"
                  : `${activeBucket.orderCount} order${activeBucket.orderCount === 1 ? "" : "s"}`}
              </span>
            ) : (
              <span style={{ color: "var(--admin-muted)", fontWeight: 500 }}>
                Hover or focus a bar to inspect interval details
              </span>
            )}
          </div>

          <div style={{ width: "100%", overflowX: "auto" }}>
            <svg
              viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              role="img"
              aria-label={`${granularityLabel} ${activeMetric === "revenue" ? "revenue" : "order volume"} chart`}
              style={{ width: "100%", height: "auto", minWidth: "300px", display: "block" }}
            >
              {[0, 0.5, 1].map((ratio) => {
                const y = padTop + plotH * (1 - ratio);
                const tickVal = maxValue * ratio;
                const tickLabel =
                  activeMetric === "revenue"
                    ? `₹${Math.round(tickVal).toLocaleString("en-IN")}`
                    : `${Math.round(tickVal)}`;
                return (
                  <g key={ratio}>
                    <line
                      x1={padLeft}
                      y1={y}
                      x2={svgWidth - padRight}
                      y2={y}
                      stroke="#E2E6EB"
                      strokeDasharray={ratio === 0 ? undefined : "3 3"}
                    />
                    <text
                      x={padLeft - 8}
                      y={y + 4}
                      textAnchor="end"
                      fontSize="10"
                      fill="#64748B"
                    >
                      {tickLabel}
                    </text>
                  </g>
                );
              })}

              {buckets.map((bucket, idx) => {
                const val = activeMetric === "revenue" ? (bucket.revenueInr ?? 0) : bucket.orderCount;
                const barH = val > 0 ? Math.max(3, (val / maxValue) * plotH) : 0;
                const x = padLeft + idx * stepX + (stepX - barW) / 2;
                const y = padTop + plotH - barH;
                const fillColor = activeMetric === "revenue" ? "#102B3F" : "#294B60";
                const formatted =
                  activeMetric === "revenue"
                    ? bucket.revenueInr !== null
                      ? formatInr(bucket.revenueInr)
                      : "Unavailable (partial refund)"
                    : `${bucket.orderCount} orders`;

                return (
                  <g key={bucket.key}>
                    {barH > 0 ? (
                      <rect
                        x={x}
                        y={y}
                        width={barW}
                        height={barH}
                        rx={3}
                        fill={fillColor}
                        className="admin-chart-bar"
                        tabIndex={0}
                        aria-label={`${bucket.label}: ${formatted}`}
                        onMouseEnter={() => setHoveredIdx(idx)}
                        onMouseLeave={() => setHoveredIdx(null)}
                        onFocus={() => setHoveredIdx(idx)}
                        onBlur={() => setHoveredIdx(null)}
                      />
                    ) : null}

                    {idx % labelStride === 0 ? (
                      <text
                        x={padLeft + idx * stepX + stepX / 2}
                        y={svgHeight - 10}
                        textAnchor="middle"
                        fontSize="10"
                        fill="#64748B"
                      >
                        {bucket.label}
                      </text>
                    ) : null}
                  </g>
                );
              })}
            </svg>
          </div>
          <figcaption className="sr-only">
            {granularityLabel} breakdown totalling{" "}
            {activeMetric === "revenue" ? formatInr(totalValue) : `${totalValue} orders`}.
          </figcaption>
        </figure>
      )}
    </div>
  );
}

export function OrderStatusDonutChart({
  totalOrders,
  slices,
}: {
  totalOrders: number;
  slices: readonly DashboardOrderStatusSliceDto[];
}) {
  if (totalOrders === 0) {
    return (
      <AdminEmptyState
        icon={<PieChart size={20} />}
        title="No placed orders in this range"
        description="Order status distribution appears once genuine orders are placed."
      />
    );
  }

  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  const nonZero = slices.filter((s) => s.count > 0);
  const segments = nonZero.reduce<{ slice: DashboardOrderStatusSliceDto; dash: number; offset: number }[]>(
    (acc, slice) => {
      const prevUsed = acc.reduce((sum, item) => sum + item.dash, 0);
      const dash = (slice.count / totalOrders) * circumference;
      acc.push({ slice, dash, offset: -prevUsed });
      return acc;
    },
    [],
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
      <div style={{ display: "flex", justifyContent: "center" }}>
        <svg
          width="156"
          height="156"
          viewBox="0 0 156 156"
          role="img"
          aria-label={`Order status distribution across ${totalOrders} placed orders`}
        >
          <circle
            cx="78"
            cy="78"
            r={radius}
            fill="none"
            stroke="#EEF2F6"
            strokeWidth="20"
          />
          {segments.map(({ slice, dash, offset }) => (
            <circle
              key={slice.key}
              cx="78"
              cy="78"
              r={radius}
              fill="none"
              stroke={SLICE_COLORS[slice.key] || "#64748B"}
              strokeWidth="20"
              strokeDasharray={`${dash} ${circumference - dash}`}
              strokeDashoffset={offset}
              transform="rotate(-90 78 78)"
            />
          ))}
          <text
            x="78"
            y="74"
            textAnchor="middle"
            fontSize="22"
            fontWeight="700"
            fill="#102B3F"
          >
            {totalOrders}
          </text>
          <text
            x="78"
            y="92"
            textAnchor="middle"
            fontSize="11"
            fontWeight="600"
            fill="#64748B"
          >
            Total Orders
          </text>
        </svg>
      </div>

      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: "0.45rem" }}>
        {slices.map((slice) => {
          const pct = totalOrders > 0 ? Math.round((slice.count / totalOrders) * 100) : 0;
          return (
            <li
              key={slice.key}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "0.5rem",
                fontSize: "0.84rem",
              }}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: "0.5rem", color: "var(--admin-text)" }}>
                <span
                  aria-hidden="true"
                  style={{
                    width: "0.65rem",
                    height: "0.65rem",
                    borderRadius: "999px",
                    background: SLICE_COLORS[slice.key] || "#64748B",
                    flexShrink: 0,
                  }}
                />
                <span>{slice.label}</span>
              </span>
              <span style={{ fontWeight: 600, color: "var(--admin-navy)", fontVariantNumeric: "tabular-nums" }}>
                {slice.count} ({pct}%)
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
