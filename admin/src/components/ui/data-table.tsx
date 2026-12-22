"use client";

import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import type { ReactNode } from "react";
import { AdminEmptyState, AdminErrorState, AdminLoadingSkeleton, AdminPagination } from "./data-display";

export type AdminTableSort = {
  key: string;
  direction: "asc" | "desc";
};

export type AdminTableColumn<T> = {
  key: string;
  header: string;
  align?: "left" | "center" | "right";
  sortable?: boolean;
  sortKey?: string;
  width?: string;
  render: (row: T) => ReactNode;
};

type AdminDataTableProps<T> = {
  columns: readonly AdminTableColumn<T>[];
  rows: readonly T[];
  rowKey: (row: T) => string;
  caption?: string;
  sort?: AdminTableSort | null;
  onSortChange?: (nextSort: AdminTableSort) => void;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: ReactNode;
  renderRowActions?: (row: T) => ReactNode;
  onRowClick?: (row: T) => void;
  pagination?: {
    page: number;
    pageSize: number;
    totalItems: number;
    onPageChange: (nextPage: number) => void;
    onPageSizeChange?: (nextSize: number) => void;
  };
};

export function AdminDataTable<T>({
  columns,
  rows,
  rowKey,
  caption,
  sort,
  onSortChange,
  loading = false,
  error = null,
  onRetry,
  emptyTitle = "No records found",
  emptyDescription = "Adjust your search or filters to inspect matching entries.",
  emptyAction,
  renderRowActions,
  onRowClick,
  pagination,
}: AdminDataTableProps<T>) {
  if (loading) {
    return <AdminLoadingSkeleton rows={5} columns={Math.min(columns.length + (renderRowActions ? 1 : 0), 6)} />;
  }

  if (error) {
    return <AdminErrorState description={error} onRetry={onRetry} />;
  }

  if (rows.length === 0) {
    return <AdminEmptyState title={emptyTitle} description={emptyDescription} action={emptyAction} />;
  }

  function handleSort(column: AdminTableColumn<T>) {
    if (!column.sortable || !onSortChange) return;
    const key = column.sortKey || column.key;
    if (sort && sort.key === key) {
      onSortChange({ key, direction: sort.direction === "asc" ? "desc" : "asc" });
    } else {
      onSortChange({ key, direction: "asc" });
    }
  }

  return (
    <div>
      <div className="admin-table-scroll">
        <table className="admin-table">
          {caption ? <caption className="sr-only">{caption}</caption> : null}
          <thead>
            <tr>
              {columns.map((col) => {
                const activeSortKey = col.sortKey || col.key;
                const isSorted = sort?.key === activeSortKey;
                const alignStyle = col.align ? { textAlign: col.align } : undefined;
                const ariaSort = col.sortable
                  ? isSorted
                    ? sort?.direction === "asc"
                      ? "ascending"
                      : "descending"
                    : "none"
                  : undefined;

                return (
                  <th key={col.key} style={{ ...alignStyle, width: col.width }} aria-sort={ariaSort}>
                    {col.sortable && onSortChange ? (
                      <button
                        type="button"
                        className="admin-sort-btn"
                        onClick={() => handleSort(col)}
                      >
                        <span>{col.header}</span>
                        {isSorted ? (
                          sort?.direction === "asc" ? (
                            <ArrowUp size={13} aria-hidden="true" />
                          ) : (
                            <ArrowDown size={13} aria-hidden="true" />
                          )
                        ) : (
                          <ArrowUpDown size={13} style={{ opacity: 0.55 }} aria-hidden="true" />
                        )}
                      </button>
                    ) : (
                      col.header
                    )}
                  </th>
                );
              })}
              {renderRowActions ? (
                <th style={{ textAlign: "right", width: "4.5rem" }}>Actions</th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={rowKey(row)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                style={onRowClick ? { cursor: "pointer" } : undefined}
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    style={col.align ? { textAlign: col.align, fontVariantNumeric: col.align === "right" ? "tabular-nums" : undefined } : undefined}
                  >
                    {col.render(row)}
                  </td>
                ))}
                {renderRowActions ? (
                  <td style={{ textAlign: "right" }} onClick={(e) => e.stopPropagation()}>
                    {renderRowActions(row)}
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {pagination ? (
        <AdminPagination
          page={pagination.page}
          pageSize={pagination.pageSize}
          totalItems={pagination.totalItems}
          onPageChange={pagination.onPageChange}
          onPageSizeChange={pagination.onPageSizeChange}
        />
      ) : null}
    </div>
  );
}
