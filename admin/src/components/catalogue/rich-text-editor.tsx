"use client";

import type { AdminMediaAssetDto } from "@shared/admin-catalogue";
import { sanitizeRichTextHtml } from "@shared/rich-text";
import {
  Bold,
  Eye,
  Heading2,
  Heading3,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Pilcrow,
  Redo2,
  Table2,
  Underline,
  Undo2,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { MediaPickerModal } from "./media-picker-modal";
import { resolveAdminAssetPreviewUrl } from "@/lib/catalogue-media-url";

type RichTextEditorProps = {
  id: string;
  label: string;
  value: string;
  onChange: (nextHtml: string) => void;
  hint?: string;
  canUploadMedia?: boolean;
};

export function RichTextEditor({
  id,
  label,
  value,
  onChange,
  hint,
  canUploadMedia = true,
}: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [showMediaPicker, setShowMediaPicker] = useState(false);
  const [linkPromptOpen, setLinkPromptOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("https://");
  const lastAppliedValue = useRef<string>(value);

  useEffect(() => {
    const el = editorRef.current;
    if (!el || showPreview) return;
    if (value !== lastAppliedValue.current && el.innerHTML !== value) {
      el.innerHTML = sanitizeRichTextHtml(value) ?? "";
      lastAppliedValue.current = value;
    }
  }, [value, showPreview]);

  useEffect(() => {
    const el = editorRef.current;
    if (!el || showPreview) return;
    el.innerHTML = sanitizeRichTextHtml(value) ?? "";
    lastAppliedValue.current = value;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showPreview]);

  function emitSanitized() {
    const el = editorRef.current;
    if (!el) return;
    const cleaned = sanitizeRichTextHtml(el.innerHTML) ?? "";
    lastAppliedValue.current = cleaned;
    onChange(cleaned);
  }

  function execCmd(command: string, arg?: string) {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    document.execCommand(command, false, arg);
    emitSanitized();
  }

  function insertTable() {
    const html =
      '<table><thead><tr><th scope="col">Column 1</th><th scope="col">Column 2</th></tr></thead><tbody><tr><td>Detail 1</td><td>Detail 2</td></tr></tbody></table><p></p>';
    execCmd("insertHTML", html);
  }

  function handleInsertMedia(asset: AdminMediaAssetDto) {
    const src = asset.source === "BACKEND_MEDIA" ? `/media/catalogue/${asset.storageKey}` : asset.storageKey;
    const safeAlt = asset.alt.replace(/"/g, "&quot;");
    const el = editorRef.current;
    if (el) {
      el.focus();
      document.execCommand("insertHTML", false, `<img src="${src}" alt="${safeAlt}">`);
      emitSanitized();
    } else {
      const next = `${value || ""}<p><img src="${src}" alt="${safeAlt}"></p>`;
      onChange(sanitizeRichTextHtml(next) ?? "");
    }
  }

  function applyLink() {
    const trimmed = linkUrl.trim();
    setLinkPromptOpen(false);
    if (!trimmed) return;
    execCmd("createLink", trimmed);
    setLinkUrl("https://");
  }

  const sanitizedPreview = sanitizeRichTextHtml(value);

  // Replace public storageKeys visually inside admin preview via same-origin proxy
  const adminVisualPreviewHtml = (sanitizedPreview ?? "").replace(
    /src="(\/(?:products|home|businesses)\/[^"]+)"/gi,
    (_, path) => `src="${resolveAdminAssetPreviewUrl(path) ?? path}"`,
  );

  return (
    <div className="admin-field">
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.75rem" }}>
        <label className="admin-label" htmlFor={`${id}-surface`}>
          {label}
        </label>
        <button
          type="button"
          className="admin-btn admin-btn-ghost admin-btn-sm"
          onClick={() => setShowPreview((p) => !p)}
        >
          <Eye size={14} aria-hidden="true" />
          <span>{showPreview ? "Back to editor" : "Preview sanitized output"}</span>
        </button>
      </div>

      {showPreview ? (
        <div className="admin-rte-shell" style={{ padding: "1rem", background: "var(--admin-surface)" }}>
          {adminVisualPreviewHtml ? (
            <div
              className="admin-rte-surface"
              style={{ minHeight: "8rem", padding: 0 }}
              dangerouslySetInnerHTML={{ __html: adminVisualPreviewHtml }}
            />
          ) : (
            <p style={{ margin: 0, color: "var(--admin-muted)", fontSize: "0.86rem" }}>
              Nothing entered yet.
            </p>
          )}
        </div>
      ) : (
        <div className="admin-rte-shell">
          <div className="admin-rte-toolbar" role="toolbar" aria-label={`${label} formatting toolbar`}>
            <button type="button" className="admin-rte-btn" title="Paragraph" aria-label="Paragraph" onClick={() => execCmd("formatBlock", "P")}>
              <Pilcrow size={15} aria-hidden="true" />
            </button>
            <button type="button" className="admin-rte-btn" title="Heading 2" aria-label="Heading 2" onClick={() => execCmd("formatBlock", "H2")}>
              <Heading2 size={15} aria-hidden="true" />
            </button>
            <button type="button" className="admin-rte-btn" title="Heading 3" aria-label="Heading 3" onClick={() => execCmd("formatBlock", "H3")}>
              <Heading3 size={15} aria-hidden="true" />
            </button>
            <button type="button" className="admin-rte-btn" title="Bold" aria-label="Bold" onClick={() => execCmd("bold")}>
              <Bold size={15} aria-hidden="true" />
            </button>
            <button type="button" className="admin-rte-btn" title="Italic" aria-label="Italic" onClick={() => execCmd("italic")}>
              <Italic size={15} aria-hidden="true" />
            </button>
            <button type="button" className="admin-rte-btn" title="Underline" aria-label="Underline" onClick={() => execCmd("underline")}>
              <Underline size={15} aria-hidden="true" />
            </button>
            <button type="button" className="admin-rte-btn" title="Bullet list" aria-label="Bullet list" onClick={() => execCmd("insertUnorderedList")}>
              <List size={15} aria-hidden="true" />
            </button>
            <button type="button" className="admin-rte-btn" title="Numbered list" aria-label="Numbered list" onClick={() => execCmd("insertOrderedList")}>
              <ListOrdered size={15} aria-hidden="true" />
            </button>
            <button type="button" className="admin-rte-btn" title="Insert link" aria-label="Insert link" onClick={() => setLinkPromptOpen((o) => !o)}>
              <Link2 size={15} aria-hidden="true" />
            </button>
            <button type="button" className="admin-rte-btn" title="Insert table" aria-label="Insert table" onClick={insertTable}>
              <Table2 size={15} aria-hidden="true" />
            </button>
            <button type="button" className="admin-rte-btn" title="Insert media" aria-label="Insert media" onClick={() => setShowMediaPicker(true)}>
              <ImagePlus size={15} aria-hidden="true" />
            </button>
            <span style={{ flex: 1 }} />
            <button type="button" className="admin-rte-btn" title="Undo" aria-label="Undo" onClick={() => execCmd("undo")}>
              <Undo2 size={15} aria-hidden="true" />
            </button>
            <button type="button" className="admin-rte-btn" title="Redo" aria-label="Redo" onClick={() => execCmd("redo")}>
              <Redo2 size={15} aria-hidden="true" />
            </button>
          </div>

          {linkPromptOpen ? (
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: "0.5rem",
                alignItems: "center",
                padding: "0.55rem 0.75rem",
                background: "#f8fafc",
                borderBottom: "1px solid var(--admin-border)",
              }}
            >
              <input
                type="url"
                aria-label="Link URL"
                placeholder="https://example.com or /shop/slug"
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                className="admin-input"
                style={{ flex: 1, minWidth: "180px", minHeight: "2rem", padding: "0.3rem 0.6rem", fontSize: "0.84rem" }}
              />
              <button type="button" className="admin-btn admin-btn-primary admin-btn-sm" onClick={applyLink}>
                Apply link
              </button>
              <button type="button" className="admin-btn admin-btn-ghost admin-btn-sm" onClick={() => setLinkPromptOpen(false)}>
                Cancel
              </button>
            </div>
          ) : null}

          <div
            id={`${id}-surface`}
            ref={editorRef}
            role="textbox"
            aria-multiline="true"
            aria-label={label}
            contentEditable
            suppressContentEditableWarning
            onBlur={emitSanitized}
            className="admin-rte-surface"
          />
        </div>
      )}

      {hint ? (
        <p style={{ margin: 0, fontSize: "0.78rem", color: "var(--admin-muted)" }}>{hint}</p>
      ) : null}

      <MediaPickerModal
        open={showMediaPicker}
        onClose={() => setShowMediaPicker(false)}
        title="Insert image into rich text"
        canUpload={canUploadMedia}
        onSelect={handleInsertMedia}
      />
    </div>
  );
}
