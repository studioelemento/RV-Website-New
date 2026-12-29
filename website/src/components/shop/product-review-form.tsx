"use client";

import { CircleCheck, Star, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  reviewCaptchaAction,
  reviewLimits,
  reviewRatingLabels,
  type ReviewFieldErrors,
} from "@shared/reviews";
import { Button, IconButton, TextLink } from "@/components/ui/actions";
import { CaptchaWidget } from "@/components/ui/captcha-widget";
import { Checkbox, Input, Textarea } from "@/components/ui/fields";
import type { CaptchaClientConfig } from "@/lib/review-preview";

type ProductReviewFormProps = {
  slug: string;
  productName: string;
  captchaConfig: CaptchaClientConfig;
  onClose: () => void;
};

type FormOutcome =
  | { kind: "success" }
  | { kind: "error"; message: string; fields?: ReviewFieldErrors };

const unavailable = "We couldn’t save your review right now. Please try again.";

export function ProductReviewForm({ slug, productName, captchaConfig, onClose }: ProductReviewFormProps) {
  const [rating, setRating] = useState<0 | 1 | 2 | 3 | 4 | 5>(0);
  const [hoveredRating, setHoveredRating] = useState<0 | 1 | 2 | 3 | 4 | 5>(0);
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [privacyAcknowledged, setPrivacyAcknowledged] = useState(false);
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaError, setCaptchaError] = useState<string | null>(null);
  const [resetSignal, setResetSignal] = useState(0);

  const [pending, setPending] = useState(false);
  const [outcome, setOutcome] = useState<FormOutcome | null>(null);
  const locked = useRef(false);
  const attempt = useRef<{ fingerprint: string; key: string } | null>(null);
  const feedbackRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const starRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    if (outcome) feedbackRef.current?.focus();
  }, [outcome]);

  function selectStar(value: 1 | 2 | 3 | 4 | 5, focus = false) {
    setRating(value);
    if (focus) starRefs.current[value - 1]?.focus();
  }

  function handleStarKeyDown(currentValue: 1 | 2 | 3 | 4 | 5, key: string) {
    if (key === "ArrowRight" || key === "ArrowUp") {
      const next = (currentValue === 5 ? 1 : currentValue + 1) as 1 | 2 | 3 | 4 | 5;
      selectStar(next, true);
    } else if (key === "ArrowLeft" || key === "ArrowDown") {
      const prev = (currentValue === 1 ? 5 : currentValue - 1) as 1 | 2 | 3 | 4 | 5;
      selectStar(prev, true);
    }
  }

  function focusFirstInvalid(fields?: ReviewFieldErrors) {
    if (!fields) return;
    if (fields.rating) {
      starRefs.current[0]?.focus();
      return;
    }
    const order: (keyof ReviewFieldErrors)[] = ["displayName", "email", "title", "body", "privacyAcknowledged"];
    for (const key of order) {
      if (fields[key]) {
        const el = formRef.current?.elements.namedItem(key);
        if (el instanceof HTMLElement) {
          el.focus();
          return;
        }
      }
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked.current) return;
    locked.current = true;
    setPending(true);
    setOutcome(null);

    const formData = new FormData(event.currentTarget);
    const payload = {
      rating,
      displayName,
      email,
      title,
      body,
      privacyAcknowledged,
      ...(captchaConfig.enabled ? { captchaToken } : {}),
      website: formData.get("website") ?? "",
    };
    const fingerprint = JSON.stringify({
      rating: payload.rating,
      displayName: payload.displayName,
      email: payload.email,
      title: payload.title,
      body: payload.body,
      privacyAcknowledged: payload.privacyAcknowledged,
    });

    try {
      if (attempt.current?.fingerprint !== fingerprint) {
        attempt.current = { fingerprint, key: crypto.randomUUID() };
      }

      const response = await fetch(`/api/products/${encodeURIComponent(slug)}/reviews`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, submissionKey: attempt.current.key }),
      });
      const result = await response.json();

      if (response.ok && result?.ok === true && result.data?.submitted === true) {
        setRating(0);
        setHoveredRating(0);
        setDisplayName("");
        setEmail("");
        setTitle("");
        setBody("");
        setPrivacyAcknowledged(false);
        setCaptchaToken("");
        setCaptchaError(null);
        setResetSignal(s => s + 1);
        attempt.current = null;
        setOutcome({ kind: "success" });
        return;
      }

      const fields = result?.error?.fields as ReviewFieldErrors | undefined;
      const code = result?.error?.code as string | undefined;
      if (code === "CAPTCHA_EXPIRED" || code === "CAPTCHA_INVALID" || !response.ok) {
        if (code === "CAPTCHA_EXPIRED" || code === "CAPTCHA_INVALID") {
          setCaptchaToken("");
          setResetSignal(s => s + 1);
        }
      }

      setOutcome({
        kind: "error",
        message: typeof result?.error?.message === "string" ? result.error.message : unavailable,
        fields,
      });
      window.requestAnimationFrame(() => focusFirstInvalid(fields));
    } catch {
      setOutcome({ kind: "error", message: unavailable });
    } finally {
      locked.current = false;
      setPending(false);
    }
  }

  const errors = outcome?.kind === "error" ? outcome.fields : undefined;
  const activeDisplayRating = hoveredRating || rating;
  const ratingErrorId = errors?.rating ? "pdp-review-rating-error" : undefined;

  return (
    <div id="pdp-review-form-panel" className="pdp-review-form-panel">
      <div className="pdp-review-form-header">
        <div>
          <h3 className="pdp-review-form-heading">Write a Review</h3>
          <p className="pdp-review-form-subheading">
            Reviewing <strong>{productName}</strong>. Submitted reviews are moderated before publication.
          </p>
        </div>
        <IconButton label="Close review form" onClick={onClose}>
          <X size={20} aria-hidden="true" />
        </IconButton>
      </div>

      {outcome && (
        <div
          ref={feedbackRef}
          tabIndex={-1}
          role={outcome.kind === "success" ? "status" : "alert"}
          className={`pdp-review-feedback pdp-review-feedback--${outcome.kind}`}
        >
          {outcome.kind === "success" ? (
            <>
              <strong>
                <CircleCheck size={20} aria-hidden="true" />
                Thank you for sharing your experience.
              </strong>
              <p>Your review has been submitted and will appear on the product page after moderation.</p>
            </>
          ) : (
            <p>{outcome.message}</p>
          )}
        </div>
      )}

      <form
        ref={formRef}
        className="pdp-review-form"
        onSubmit={handleSubmit}
        noValidate
        aria-busy={pending}
        aria-label={`Submit a review for ${productName}`}
      >
        <fieldset disabled={pending}>
          <div className="pdp-review-rating-field">
            <span className="pdp-review-field-label" id="pdp-rating-group-label">
              Your rating <span aria-hidden="true">*</span>
            </span>
            <div
              className="pdp-star-picker"
              role="radiogroup"
              aria-labelledby="pdp-rating-group-label"
              aria-describedby={ratingErrorId}
            >
              {([1, 2, 3, 4, 5] as const).map((value) => {
                const selected = rating === value;
                const filled = value <= activeDisplayRating;
                return (
                  <button
                    key={value}
                    ref={(el) => { starRefs.current[value - 1] = el; }}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-label={`${value} ${value === 1 ? "star" : "stars"} — ${reviewRatingLabels[value]}`}
                    tabIndex={rating === 0 ? (value === 1 ? 0 : -1) : (selected ? 0 : -1)}
                    className="pdp-star-picker-btn"
                    data-filled={filled || undefined}
                    onMouseEnter={() => setHoveredRating(value)}
                    onMouseLeave={() => setHoveredRating(0)}
                    onClick={() => selectStar(value)}
                    onKeyDown={(event) => {
                      if (event.key.startsWith("Arrow")) {
                        event.preventDefault();
                        handleStarKeyDown(value, event.key);
                      }
                    }}
                  >
                    <Star size={24} fill={filled ? "currentColor" : "none"} aria-hidden="true" />
                  </button>
                );
              })}
              {activeDisplayRating > 0 && (
                <span className="pdp-star-picker-text">
                  {reviewRatingLabels[activeDisplayRating as 1 | 2 | 3 | 4 | 5]}
                </span>
              )}
            </div>
            {errors?.rating && (
              <span id={ratingErrorId} className="rv-field-error">
                {errors.rating}
              </span>
            )}
          </div>

          <div className="pdp-review-form-grid">
            <Input
              name="displayName"
              label="Reviewer name"
              autoComplete="name"
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              maxLength={reviewLimits.displayName}
              required
              error={errors?.displayName}
            />
            <Input
              name="email"
              label="Email address"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              maxLength={reviewLimits.email}
              hint="Private — your email address will not be displayed publicly."
              required
              error={errors?.email}
            />
          </div>

          <Input
            name="title"
            label="Review title (optional)"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={reviewLimits.title}
            error={errors?.title}
          />

          <div className="pdp-review-body-field">
            <Textarea
              name="body"
              label="Written review"
              rows={4}
              value={body}
              onChange={(event) => setBody(event.target.value)}
              maxLength={reviewLimits.body}
              hint={`Minimum ${reviewLimits.bodyMin} characters. Plain text only.`}
              required
              error={errors?.body}
            />
            <p className="pdp-review-char-count" aria-live="polite">
              {body.length} / {reviewLimits.body}
            </p>
          </div>

          <div hidden>
            <input name="website" autoComplete="off" tabIndex={-1} aria-hidden="true" />
          </div>

          <div className="pdp-review-privacy">
            <Checkbox
              name="privacyAcknowledged"
              label="I acknowledge the Privacy Policy."
              checked={privacyAcknowledged}
              onChange={(event) => setPrivacyAcknowledged(event.target.checked)}
              required
              error={errors?.privacyAcknowledged}
              aria-describedby="pdp-review-policy-link"
            />
            <TextLink id="pdp-review-policy-link" href="/privacy-policy" target="_blank" rel="noopener">
              Read the Privacy Policy (opens in a new tab)
            </TextLink>
          </div>

          {captchaConfig.enabled ? (
            <CaptchaWidget
              config={captchaConfig}
              action={reviewCaptchaAction}
              resetSignal={resetSignal}
              onTokenChange={setCaptchaToken}
              onStatusError={setCaptchaError}
              error={captchaError ?? errors?.captchaToken}
            />
          ) : null}

          <div className="pdp-review-form-actions">
            <Button
              type="submit"
              disabled={pending || (captchaConfig.enabled && !captchaConfig.configured)}
            >
              {pending ? "Submitting review…" : "Submit Review"}
            </Button>
            <Button type="button" variant="quiet" onClick={onClose} disabled={pending}>
              Cancel
            </Button>
          </div>
        </fieldset>
      </form>
    </div>
  );
}
