"use client";

import Image from "next/image";
import { ChevronLeft, ChevronRight, MessageSquare, PenLine, ShieldCheck, Star } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/actions";
import type { CatalogueReviewsPage, ProductRatingSummary } from "@/lib/catalogue-product";
import type { CaptchaClientConfig } from "@/lib/review-preview";
import dynamic from "next/dynamic";

const ProductReviewForm = dynamic(() => import("./product-review-form").then((module) => module.ProductReviewForm), {
  loading: () => <p role="status">Loading review form…</p>,
});

type ReviewSortValue = "newest" | "highest" | "lowest";

type ProductReviewsProps = {
  slug: string;
  productName: string;
  initialReviews: CatalogueReviewsPage | null;
  fallbackRating: ProductRatingSummary;
  canSubmitReview: boolean;
  captchaConfig: CaptchaClientConfig;
};

const dateFormatter = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

function formatReviewDate(isoDate: string) {
  const parsed = new Date(isoDate);
  return Number.isNaN(parsed.getTime()) ? "" : dateFormatter.format(parsed);
}

function reviewerInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  return `${parts[0].slice(0, 1)}${parts[parts.length - 1].slice(0, 1)}`.toUpperCase();
}

function StarRow({ rating, label }: { rating: number; label: string }) {
  return (
    <span className="pdp-stars" aria-label={label}>
      {[1, 2, 3, 4, 5].map((value) => (
        <Star
          key={value}
          size={15}
          aria-hidden="true"
          fill={value <= Math.round(rating) ? "currentColor" : "none"}
          className={value <= Math.round(rating) ? "pdp-star--filled" : "pdp-star--empty"}
        />
      ))}
    </span>
  );
}

export function ProductReviews({
  slug,
  productName,
  initialReviews,
  fallbackRating,
  canSubmitReview,
  captchaConfig,
}: ProductReviewsProps) {
  const [reviewsPage, setReviewsPage] = useState<CatalogueReviewsPage | null>(initialReviews);
  const [sort, setSort] = useState<ReviewSortValue>("newest");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const writeButtonRef = useRef<HTMLButtonElement>(null);

  const rating = reviewsPage?.rating ?? fallbackRating;
  const pagination = reviewsPage?.pagination;
  const items = reviewsPage?.items ?? [];

  async function loadPage(nextPage: number, nextSort: ReviewSortValue) {
    setLoading(true);
    setError(null);
    try {
      const limit = pagination?.limit ?? 6;
      const response = await fetch(
        `/api/products/${encodeURIComponent(slug)}/reviews?page=${nextPage}&limit=${limit}&sort=${nextSort}`,
        { cache: "no-store" },
      );
      const payload = await response.json();
      if (!response.ok || payload?.ok !== true || !payload.data) {
        setError("Reviews could not be refreshed right now. Please try again.");
        return;
      }
      setReviewsPage(payload.data as CatalogueReviewsPage);
      setSort(nextSort);
    } catch {
      setError("Reviews could not be refreshed right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="pdp-reviews" aria-busy={loading}>
      <div className="pdp-reviews-summary">
        <div className="pdp-reviews-score">
          <p className="pdp-reviews-average">
            {rating.average !== null ? rating.average.toFixed(2) : "—"}
            <span>out of 5</span>
          </p>
          {rating.average !== null && rating.count > 0 && (
            <StarRow rating={rating.average} label={`${rating.average.toFixed(2)} out of 5 stars`} />
          )}
          <p className="pdp-reviews-count">
            {rating.count === 0
              ? "No customer reviews yet"
              : `Based on ${rating.count} ${rating.count === 1 ? "review" : "reviews"}`}
          </p>
        </div>

        <ul className="pdp-rating-bars" role="list" aria-label="Rating distribution">
          {(["5", "4", "3", "2", "1"] as const).map((starKey) => {
            const count = rating.distribution[starKey] ?? 0;
            const percentage = rating.count > 0 ? Math.round((count / rating.count) * 100) : 0;
            return (
              <li key={starKey} className="pdp-rating-bar-row">
                <span className="pdp-rating-bar-label">{starKey} star{starKey === "1" ? "" : "s"}</span>
                <span className="pdp-rating-bar-track" aria-hidden="true">
                  <span className="pdp-rating-bar-fill" style={{ width: `${percentage}%` }} />
                </span>
                <span className="pdp-rating-bar-count">{count}</span>
              </li>
            );
          })}
        </ul>

        {canSubmitReview && (
          <div className="pdp-reviews-cta">
            <h3 className="pdp-reviews-cta-heading">Share your experience</h3>
            <p className="pdp-reviews-cta-text">Help others learn more about this product.</p>
            <Button
              ref={writeButtonRef}
              variant={formOpen ? "secondary" : "primary"}
              aria-expanded={formOpen}
              aria-controls="pdp-review-form-panel"
              className="pdp-write-review-btn"
              onClick={() => setFormOpen(open => !open)}
            >
              <PenLine size={16} aria-hidden="true" />
              {formOpen ? "Hide review form" : "Write a Review"}
            </Button>
          </div>
        )}
      </div>

      {canSubmitReview && formOpen && (
        <ProductReviewForm
          slug={slug}
          productName={productName}
          captchaConfig={captchaConfig}
          onClose={() => {
            setFormOpen(false);
            writeButtonRef.current?.focus();
          }}
        />
      )}

      {rating.count === 0 ? (
        <div className="pdp-reviews-empty">
          <MessageSquare size={22} aria-hidden="true" />
          <p>No customer reviews yet for this product.</p>
        </div>
      ) : (
        <>
          <div className="pdp-reviews-controls">
            <p className="pdp-reviews-showing">
              Showing {items.length} of {rating.count} {rating.count === 1 ? "review" : "reviews"}
            </p>
            <label className="pdp-reviews-sort">
              <span>Sort by</span>
              <select
                className="rv-control"
                value={sort}
                disabled={loading}
                onChange={(event) => void loadPage(1, event.target.value as ReviewSortValue)}
              >
                <option value="newest">Most recent</option>
                <option value="highest">Highest rated</option>
                <option value="lowest">Lowest rated</option>
              </select>
            </label>
          </div>

          {error && (
            <p className="pdp-reviews-error" role="alert">
              {error}
            </p>
          )}

          {!reviewsPage ? (
            <p className="pdp-reviews-error" role="alert">
              Customer reviews are temporarily unavailable. Please check again shortly.
            </p>
          ) : (
            <ol className="pdp-review-list" role="list">
              {items.map((review, index) => (
                <li key={`${review.displayName}-${review.publishedAt}-${index}`} className="pdp-review-card">
                  <div className="pdp-review-head">
                    <div className="pdp-review-reviewer">
                      <span className="pdp-review-avatar" aria-hidden="true">
                        {reviewerInitials(review.displayName)}
                      </span>
                      <div>
                        <div className="pdp-review-author-row">
                          <p className="pdp-review-author">{review.displayName}</p>
                          {review.verifiedPurchase === true && (
                            <span className="pdp-review-verified">
                              <ShieldCheck size={13} aria-hidden="true" />
                              Verified Purchase
                            </span>
                          )}
                        </div>
                        <StarRow rating={review.rating} label={`${review.rating} out of 5 stars`} />
                      </div>
                    </div>
                    <time className="pdp-review-date" dateTime={review.publishedAt}>
                      {formatReviewDate(review.publishedAt)}
                    </time>
                  </div>

                  {review.title && <h3 className="pdp-review-title">{review.title}</h3>}
                  <p className="pdp-review-body">{review.body}</p>

                  {review.images.length > 0 && (
                    <ul className="pdp-review-images" role="list" aria-label="Review photographs">
                      {review.images.map((image) => (
                        <li key={image.url}>
                          <Image
                            src={image.url}
                            alt={image.alt || `Review image by ${review.displayName}`}
                            width={72}
                            height={72}
                            unoptimized={image.url.startsWith("https:")}
                          />
                        </li>
                      ))}
                    </ul>
                  )}

                  {review.replies.length > 0 && (
                    <div className="pdp-review-replies" aria-label="Official company response">
                      {review.replies.map((reply, replyIndex) => (
                        <div key={`${reply.publishedAt}-${replyIndex}`} className="pdp-review-reply">
                          <p className="pdp-review-reply-meta">
                            <span className="pdp-review-reply-badge">
                              <ShieldCheck size={14} aria-hidden="true" />
                              <strong>{reply.authorName}</strong>
                            </span>
                            <time dateTime={reply.publishedAt}>{formatReviewDate(reply.publishedAt)}</time>
                          </p>
                          <p className="pdp-review-reply-body">{reply.body}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </li>
              ))}
            </ol>
          )}

          {pagination && pagination.totalPages > 1 && (
            <nav className="pdp-reviews-pagination" aria-label="Reviews pagination">
              <Button
                variant="secondary"
                disabled={loading || pagination.page <= 1}
                onClick={() => void loadPage(pagination.page - 1, sort)}
              >
                <ChevronLeft size={16} aria-hidden="true" />
                Previous
              </Button>
              <span className="pdp-reviews-page-info">
                Page {pagination.page} of {pagination.totalPages}
              </span>
              <Button
                variant="secondary"
                disabled={loading || pagination.page >= pagination.totalPages}
                onClick={() => void loadPage(pagination.page + 1, sort)}
              >
                Next
                <ChevronRight size={16} aria-hidden="true" />
              </Button>
            </nav>
          )}
        </>
      )}
    </div>
  );
}
