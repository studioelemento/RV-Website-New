"use client";

import { Eye, Plus, RotateCcw, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import {
  AdminActionMenu,
  AdminButton,
  AdminCheckbox,
  AdminConfirmationDialog,
  AdminDataTable,
  AdminDateInput,
  AdminFilterSelect,
  AdminModalDialog,
  AdminNumberInput,
  AdminPageHeader,
  AdminRadioGroup,
  AdminSearchInput,
  AdminSectionPanel,
  AdminSelect,
  AdminSidePanel,
  AdminStatusBadge,
  AdminSwitch,
  AdminTabs,
  AdminTextarea,
  AdminTextInput,
  AdminToolbar,
  useAdminToast,
  type AdminBadgeTone,
  type AdminTableColumn,
  type AdminTableSort,
} from "@/components/ui";

type DemoRecord = {
  id: string;
  code: string;
  name: string;
  division: string;
  amountInr: number;
  status: "Published" | "Draft" | "Attention";
  updatedAt: string;
};

const INITIAL_DEMO_ROWS: readonly DemoRecord[] = [
  {
    id: "demo-1",
    code: "SMP-101",
    name: "Sample Nutrition Canister",
    division: "FMCG & Health Essentials",
    amountInr: 420,
    status: "Published",
    updatedAt: "2026-12-15",
  },
  {
    id: "demo-2",
    code: "SMP-102",
    name: "Sample Herbal Oil Bottle",
    division: "FMCG & Health Essentials",
    amountInr: 380,
    status: "Published",
    updatedAt: "2026-12-14",
  },
  {
    id: "demo-3",
    code: "SMP-103",
    name: "Sample Stem Geometry Kit",
    division: "Educational Toys",
    amountInr: 890,
    status: "Draft",
    updatedAt: "2026-12-13",
  },
  {
    id: "demo-4",
    code: "SMP-104",
    name: "Sample Stainless Hex Fastener Pack",
    division: "Industrial Fasteners & Bearings",
    amountInr: 1250,
    status: "Attention",
    updatedAt: "2026-12-12",
  },
  {
    id: "demo-5",
    code: "SMP-105",
    name: "Sample Vegetable Blend Refill",
    division: "FMCG & Health Essentials",
    amountInr: 230,
    status: "Published",
    updatedAt: "2026-12-11",
  },
  {
    id: "demo-6",
    code: "SMP-106",
    name: "Sample Tapered Bearing Set",
    division: "Industrial Fasteners & Bearings",
    amountInr: 2140,
    status: "Draft",
    updatedAt: "2026-12-10",
  },
];

function badgeToneForStatus(status: DemoRecord["status"]): AdminBadgeTone {
  if (status === "Published") return "success";
  if (status === "Attention") return "warning";
  return "neutral";
}

export function ComponentLibraryShowcase() {
  const { pushToast } = useAdminToast();
  const [activeTab, setActiveTab] = useState("table");

  // Data table interactive demo state
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [sort, setSort] = useState<AdminTableSort>({ key: "code", direction: "asc" });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);
  const [tableMode, setTableMode] = useState<"ready" | "loading" | "empty" | "error">("ready");

  // Overlays state
  const [inspectedRow, setInspectedRow] = useState<DemoRecord | null>(null);
  const [confirmRow, setConfirmRow] = useState<DemoRecord | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  // Form controls demo state
  const [sampleTitle, setSampleTitle] = useState("Sample Catalogue Entry");
  const [samplePrice, setSamplePrice] = useState("499");
  const [sampleDate, setSampleDate] = useState("2026-12-18");
  const [sampleDivision, setSampleDivision] = useState("fmcg");
  const [sampleNotes, setSampleNotes] = useState("Controlled sample notes for Phase 7B design system review.");
  const [sampleChecked, setSampleChecked] = useState(true);
  const [sampleRadio, setSampleRadio] = useState("standard");
  const [sampleSwitch, setSampleSwitch] = useState(true);
  const [formSubmittedError, setFormSubmittedError] = useState<string | null>(null);

  const filteredAndSorted = useMemo(() => {
    if (tableMode === "empty") return [];
    const q = search.trim().toLowerCase();
    const list = INITIAL_DEMO_ROWS.filter((row) => {
      if (statusFilter !== "ALL" && row.status !== statusFilter) return false;
      if (!q) return true;
      return (
        row.code.toLowerCase().includes(q) ||
        row.name.toLowerCase().includes(q) ||
        row.division.toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      const factor = sort.direction === "asc" ? 1 : -1;
      if (sort.key === "amountInr") return (a.amountInr - b.amountInr) * factor;
      if (sort.key === "name") return a.name.localeCompare(b.name) * factor;
      if (sort.key === "status") return a.status.localeCompare(b.status) * factor;
      return a.code.localeCompare(b.code) * factor;
    });
  }, [search, statusFilter, sort, tableMode]);

  const pagedRows = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredAndSorted.slice(start, start + pageSize);
  }, [filteredAndSorted, page, pageSize]);

  const columns: AdminTableColumn<DemoRecord>[] = [
    {
      key: "code",
      header: "Reference",
      sortable: true,
      width: "8rem",
      render: (row) => (
        <span style={{ fontFamily: "ui-monospace, Menlo, monospace", fontWeight: 600 }}>
          {row.code}
        </span>
      ),
    },
    {
      key: "name",
      header: "Sample Name",
      sortable: true,
      render: (row) => (
        <div>
          <span style={{ fontWeight: 600, color: "var(--admin-navy)" }}>{row.name}</span>
          <span style={{ display: "block", fontSize: "0.78rem", color: "var(--admin-muted)" }}>
            {row.division}
          </span>
        </div>
      ),
    },
    {
      key: "amountInr",
      header: "Rate (INR)",
      align: "right",
      sortable: true,
      render: (row) => `₹${row.amountInr.toLocaleString("en-IN")}`,
    },
    {
      key: "status",
      header: "Status",
      sortable: true,
      render: (row) => <AdminStatusBadge tone={badgeToneForStatus(row.status)}>{row.status}</AdminStatusBadge>,
    },
    {
      key: "updatedAt",
      header: "Updated",
      render: (row) => row.updatedAt,
    },
  ];

  return (
    <div>
      <AdminPageHeader
        title="Component Library Preview"
        description="Development-only visual verification route for Phase 7B layout, form, data table, badge, dialog, side-panel, and toast patterns using isolated sample data."
        summary={<AdminStatusBadge tone="warning">Development Only · Sample Fixtures</AdminStatusBadge>}
        actions={
          <>
            <AdminButton
              variant="secondary"
              size="sm"
              leftIcon={<RotateCcw size={15} />}
              onClick={() => {
                setTableMode("ready");
                setSearch("");
                setStatusFilter("ALL");
                setPage(1);
                pushToast({
                  title: "Preview reset",
                  description: "Sample data table state restored.",
                  tone: "info",
                });
              }}
            >
              Reset Preview
            </AdminButton>
            <AdminButton
              variant="primary"
              size="sm"
              leftIcon={<Plus size={15} />}
              onClick={() => setModalOpen(true)}
            >
              Open Sample Dialog
            </AdminButton>
          </>
        }
      />

      <AdminTabs
        activeTab={activeTab}
        onChange={setActiveTab}
        ariaLabel="Component library preview tabs"
        tabs={[
          { id: "table", label: "Data Table & States", count: filteredAndSorted.length },
          { id: "forms", label: "Form Controls & Validation" },
          { id: "overlays", label: "Dialogs, Drawers & Toasts" },
        ]}
      />

      <div style={{ marginTop: "1.25rem" }}>
        {activeTab === "table" ? (
          <AdminSectionPanel flush>
            <AdminToolbar
              left={
                <>
                  <AdminSearchInput
                    id="preview-table-search"
                    value={search}
                    onChange={(val) => {
                      setSearch(val);
                      setPage(1);
                    }}
                    placeholder="Filter sample records..."
                  />
                  <AdminFilterSelect
                    id="preview-status-filter"
                    label="Filter sample status"
                    value={statusFilter}
                    onChange={(val) => {
                      setStatusFilter(val);
                      setPage(1);
                    }}
                    options={[
                      { value: "ALL", label: "All Statuses" },
                      { value: "Published", label: "Published" },
                      { value: "Draft", label: "Draft" },
                      { value: "Attention", label: "Attention" },
                    ]}
                  />
                </>
              }
              right={
                <AdminFilterSelect
                  id="preview-mode-select"
                  label="Switch table preview state"
                  value={tableMode}
                  onChange={(val) => setTableMode(val as typeof tableMode)}
                  options={[
                    { value: "ready", label: "State: Populated" },
                    { value: "loading", label: "State: Loading" },
                    { value: "empty", label: "State: Empty" },
                    { value: "error", label: "State: Error" },
                  ]}
                />
              }
            />

            <AdminDataTable
              caption="Sample component table rows"
              columns={columns}
              rows={pagedRows}
              rowKey={(row) => row.id}
              sort={sort}
              onSortChange={setSort}
              loading={tableMode === "loading"}
              error={
                tableMode === "error"
                  ? "Simulated preview error state for verifying error recovery controls."
                  : null
              }
              onRetry={() => setTableMode("ready")}
              emptyTitle="No matching sample records"
              emptyDescription="Reset search filters or switch back to populated state to inspect sample rows."
              emptyAction={
                <AdminButton
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setTableMode("ready");
                    setSearch("");
                    setStatusFilter("ALL");
                  }}
                >
                  Restore Sample Rows
                </AdminButton>
              }
              renderRowActions={(row) => (
                <AdminActionMenu
                  triggerAriaLabel={`Actions for ${row.name}`}
                  items={[
                    {
                      id: "inspect",
                      label: "Inspect Details",
                      icon: <Eye size={14} />,
                      onSelect: () => setInspectedRow(row),
                    },
                    { type: "divider", id: "div" },
                    {
                      id: "delete",
                      label: "Confirm Archive",
                      icon: <Trash2 size={14} />,
                      tone: "destructive",
                      onSelect: () => setConfirmRow(row),
                    },
                  ]}
                />
              )}
              pagination={{
                page,
                pageSize,
                totalItems: filteredAndSorted.length,
                onPageChange: setPage,
                onPageSizeChange: (next) => {
                  setPageSize(next);
                  setPage(1);
                },
              }}
            />
          </AdminSectionPanel>
        ) : null}

        {activeTab === "forms" ? (
          <AdminSectionPanel
            title="Form Controls & Validation Pattern"
            description="Accessible inputs, numerical tabular fields, selects, checkboxes, radios, switches, and inline validation feedback."
          >
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!sampleTitle.trim()) {
                  setFormSubmittedError("Sample title is required.");
                  return;
                }
                setFormSubmittedError(null);
                pushToast({
                  title: "Form validation passed",
                  description: "No database changes were made in the component preview.",
                  tone: "success",
                });
              }}
              style={{ display: "grid", gap: "1.1rem", maxWidth: "46rem" }}
              noValidate
            >
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(15rem, 1fr))", gap: "1rem" }}>
                <AdminTextInput
                  id="preview-field-title"
                  label="Item Name"
                  required
                  value={sampleTitle}
                  onChange={(e) => setSampleTitle(e.target.value)}
                  error={formSubmittedError}
                  hint="Clear and submit to preview inline validation."
                />

                <AdminNumberInput
                  id="preview-field-price"
                  label="Configured Rate (INR)"
                  required
                  value={samplePrice}
                  onChange={(e) => setSamplePrice(e.target.value)}
                  hint="Uses tabular-nums spacing."
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(15rem, 1fr))", gap: "1rem" }}>
                <AdminSelect
                  id="preview-field-division"
                  label="Business Division"
                  value={sampleDivision}
                  onChange={(e) => setSampleDivision(e.target.value)}
                  options={[
                    { value: "fmcg", label: "FMCG & Health Essentials" },
                    { value: "toys", label: "Educational Toys" },
                    { value: "fasteners", label: "Industrial Fasteners & Bearings" },
                  ]}
                />

                <AdminDateInput
                  id="preview-field-date"
                  label="Effective Date"
                  value={sampleDate}
                  onChange={(e) => setSampleDate(e.target.value)}
                />
              </div>

              <AdminTextarea
                id="preview-field-notes"
                label="Editorial Notes"
                value={sampleNotes}
                onChange={(e) => setSampleNotes(e.target.value)}
              />

              <AdminCheckbox
                id="preview-field-check"
                label="Confirm configuration verification"
                description="Example accessible checkbox control with helper text."
                checked={sampleChecked}
                onChange={setSampleChecked}
              />

              <AdminRadioGroup
                name="preview-visibility-mode"
                legend="Visibility Behaviour"
                value={sampleRadio}
                onChange={setSampleRadio}
                options={[
                  { value: "standard", label: "Visible in store catalogue", description: "Displayed once published." },
                  { value: "hidden", label: "Direct URL only", description: "Accessible by link without showcase listing." },
                ]}
              />

              <AdminSwitch
                id="preview-field-switch"
                label="Preview Toggle Switch"
                description="Keyboard-accessible switch control."
                checked={sampleSwitch}
                onChange={setSampleSwitch}
              />

              <div style={{ display: "flex", gap: "0.65rem", flexWrap: "wrap", paddingTop: "0.4rem" }}>
                <AdminButton type="submit" variant="primary">
                  Validate Sample Form
                </AdminButton>
                <AdminButton
                  variant="secondary"
                  onClick={() => {
                    setSampleTitle("");
                    setFormSubmittedError("Sample title is required.");
                  }}
                >
                  Trigger Error State
                </AdminButton>
                <AdminButton variant="destructive" onClick={() => setConfirmRow(INITIAL_DEMO_ROWS[0])}>
                  Destructive Action
                </AdminButton>
                <AdminButton variant="ghost" onClick={() => setFormSubmittedError(null)}>
                  Clear Errors
                </AdminButton>
              </div>
            </form>
          </AdminSectionPanel>
        ) : null}

        {activeTab === "overlays" ? (
          <AdminSectionPanel
            title="Modals, Side Panels & Toast Notifications"
            description="Test accessible focus-trapped overlays and live notification banners."
          >
            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem" }}>
              <AdminButton variant="primary" onClick={() => setModalOpen(true)}>
                Open Modal Dialog
              </AdminButton>
              <AdminButton variant="secondary" onClick={() => setInspectedRow(INITIAL_DEMO_ROWS[0])}>
                Open Side Panel
              </AdminButton>
              <AdminButton variant="destructive" onClick={() => setConfirmRow(INITIAL_DEMO_ROWS[0])}>
                Open Confirmation Dialog
              </AdminButton>
              <AdminButton
                variant="secondary"
                onClick={() =>
                  pushToast({
                    title: "Changes confirmed",
                    description: "Sample success toast notification.",
                    tone: "success",
                  })
                }
              >
                Trigger Success Toast
              </AdminButton>
              <AdminButton
                variant="secondary"
                onClick={() =>
                  pushToast({
                    title: "Attention required",
                    description: "Sample warning toast notification.",
                    tone: "warning",
                  })
                }
              >
                Trigger Warning Toast
              </AdminButton>
            </div>
          </AdminSectionPanel>
        ) : null}
      </div>

      {/* Overlays */}
      <AdminModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Sample Administration Dialog"
        description="Accessible modal container with Escape dismissal, backdrop click, focus trapping, and focus restoration."
        footer={
          <>
            <AdminButton variant="secondary" size="sm" onClick={() => setModalOpen(false)}>
              Cancel
            </AdminButton>
            <AdminButton
              variant="primary"
              size="sm"
              onClick={() => {
                setModalOpen(false);
                pushToast({ title: "Sample dialog confirmed", tone: "success" });
              }}
            >
              Done
            </AdminButton>
          </>
        }
      >
        <p style={{ margin: 0, fontSize: "0.9rem", lineHeight: 1.55, color: "var(--admin-text)" }}>
          Future management modules (products, orders, policies, and reviews) reuse this modal foundation for structured editing and confirmation steps.
        </p>
      </AdminModalDialog>

      <AdminSidePanel
        open={Boolean(inspectedRow)}
        onClose={() => setInspectedRow(null)}
        title={inspectedRow?.name || "Inspect Record"}
        description={inspectedRow ? `${inspectedRow.code} · ${inspectedRow.division}` : undefined}
        footer={
          <AdminButton variant="secondary" size="sm" onClick={() => setInspectedRow(null)}>
            Close Inspector
          </AdminButton>
        }
      >
        {inspectedRow ? (
          <dl className="admin-dl" style={{ marginTop: 0 }}>
            <div className="admin-dl-row">
              <dt>Reference Code</dt>
              <dd>{inspectedRow.code}</dd>
            </div>
            <div className="admin-dl-row">
              <dt>Business Division</dt>
              <dd>{inspectedRow.division}</dd>
            </div>
            <div className="admin-dl-row">
              <dt>Configured Amount</dt>
              <dd>₹{inspectedRow.amountInr.toLocaleString("en-IN")}</dd>
            </div>
            <div className="admin-dl-row">
              <dt>Status</dt>
              <dd>
                <AdminStatusBadge tone={badgeToneForStatus(inspectedRow.status)}>
                  {inspectedRow.status}
                </AdminStatusBadge>
              </dd>
            </div>
          </dl>
        ) : null}
      </AdminSidePanel>

      <AdminConfirmationDialog
        open={Boolean(confirmRow)}
        onClose={() => setConfirmRow(null)}
        onConfirm={() => {
          const targetName = confirmRow?.name || "sample item";
          setConfirmRow(null);
          pushToast({
            title: "Confirmed sample action",
            description: `Action simulated cleanly for ${targetName}.`,
            tone: "success",
          });
        }}
        title="Confirm Sample Destructive Action"
        message={`Verify confirmation dialog behaviour for "${confirmRow?.name || "sample item"}". No database records are affected.`}
        confirmLabel="Confirm Action"
        confirmTone="destructive"
      />
    </div>
  );
}
