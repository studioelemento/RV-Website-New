"use client";

import { Check, Link2, Share2 } from "lucide-react";
import { useState, useSyncExternalStore } from "react";

const emptySubscribe = () => () => {};
const getNativeShareSupport = () =>
  typeof navigator !== "undefined" && typeof navigator.share === "function";
const getServerShareSupport = () => false;

type ArticleShareControlsProps = {
  title: string;
  canonicalUrl: string;
  isPreviewFixture: boolean;
  layout?: "inline" | "rail";
};

export function ArticleShareControls({
  title,
  canonicalUrl,
  isPreviewFixture,
  layout = "inline",
}: ArticleShareControlsProps) {
  const [copyState, setCopyState] = useState<"idle" | "copied" | "error">("idle");
  const canNativeShare = useSyncExternalStore(
    emptySubscribe,
    getNativeShareSupport,
    getServerShareSupport,
  );

  function resolveShareUrl(): string {
    if (typeof window !== "undefined" && isPreviewFixture) {
      return window.location.href;
    }
    return canonicalUrl;
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(resolveShareUrl());
      setCopyState("copied");
      setTimeout(() => setCopyState("idle"), 2600);
    } catch {
      setCopyState("error");
      setTimeout(() => setCopyState("idle"), 2600);
    }
  }

  async function handleNativeShare() {
    try {
      await navigator.share({ title, url: resolveShareUrl() });
    } catch {
      // User cancelled native share sheet.
    }
  }

  const encodedUrl = encodeURIComponent(canonicalUrl);
  const encodedText = encodeURIComponent(title);

  return (
    <div
      className={`article-share ${layout === "rail" ? "article-share--rail" : "article-share--inline"}`}
      role="region"
      aria-label="Share this article"
    >
      <span className="article-share-label">
        {isPreviewFixture ? "Preview link" : "Share"}
      </span>

      <div className="article-share-actions">
        <button
          type="button"
          className="article-share-btn"
          onClick={handleCopy}
          aria-label={isPreviewFixture ? "Copy local preview link" : "Copy article link"}
        >
          {copyState === "copied" ? <Check size={15} aria-hidden="true" /> : <Link2 size={15} aria-hidden="true" />}
          <span>
            {copyState === "copied"
              ? "Copied"
              : copyState === "error"
                ? "Copy failed"
                : isPreviewFixture
                  ? "Copy local link"
                  : "Copy link"}
          </span>
        </button>

        {!isPreviewFixture && canNativeShare && (
          <button
            type="button"
            className="article-share-btn"
            onClick={handleNativeShare}
            aria-label="Share via device"
          >
            <Share2 size={15} aria-hidden="true" />
            <span>Share</span>
          </button>
        )}

        {!isPreviewFixture && (
          <>
            <a
              href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`}
              target="_blank"
              rel="noopener noreferrer"
              className="article-share-link"
              aria-label="Share on LinkedIn"
            >
              LinkedIn
            </a>
            <a
              href={`https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`}
              target="_blank"
              rel="noopener noreferrer"
              className="article-share-link"
              aria-label="Share on Facebook"
            >
              Facebook
            </a>
            <a
              href={`https://wa.me/?text=${encodedText}%20${encodedUrl}`}
              target="_blank"
              rel="noopener noreferrer"
              className="article-share-link"
              aria-label="Share on WhatsApp"
            >
              WhatsApp
            </a>
          </>
        )}
      </div>

      <span className="sr-only" aria-live="polite">
        {copyState === "copied" ? "Article link copied to clipboard." : copyState === "error" ? "Could not copy link." : ""}
      </span>
    </div>
  );
}
