export type AdminReviewStatus = "PENDING" | "APPROVED" | "REJECTED" | "HIDDEN" | "SPAM";

export type AdminReviewSource = "WEBSITE" | "WOOCOMMERCE";

export type AdminReviewModerationAction =
  | "APPROVE"
  | "REJECT"
  | "HIDE"
  | "RESTORE"
  | "SPAM"
  | "RETURN_TO_PENDING";

export type AdminReviewSortKey =
  | "newest"
  | "oldest"
  | "rating_desc"
  | "rating_asc";

export const OFFICIAL_REVIEW_REPLY_AUTHOR = "Response from RV Brothers";

export const adminReviewLimits = {
  moderationReasonMax: 500,
  replyBodyMin: 5,
  replyBodyMax: 2000,
  maxBulkReviewIds: 50,
} as const;

export const ALLOWED_REVIEW_MODERATION_ACTIONS: Record<
  AdminReviewStatus,
  readonly AdminReviewModerationAction[]
> = {
  PENDING: ["APPROVE", "REJECT", "SPAM"],
  APPROVED: ["HIDE", "RETURN_TO_PENDING", "SPAM"],
  HIDDEN: ["RESTORE", "REJECT", "RETURN_TO_PENDING", "SPAM"],
  REJECTED: ["APPROVE", "RETURN_TO_PENDING", "SPAM"],
  SPAM: ["RETURN_TO_PENDING", "APPROVE", "REJECT"],
};

const ACTION_TARGET_STATUS: Record<AdminReviewModerationAction, AdminReviewStatus> = {
  APPROVE: "APPROVED",
  REJECT: "REJECTED",
  HIDE: "HIDDEN",
  RESTORE: "APPROVED",
  SPAM: "SPAM",
  RETURN_TO_PENDING: "PENDING",
};

export function resolveModerationTargetStatus(
  currentStatus: AdminReviewStatus,
  action: AdminReviewModerationAction,
): { ok: true; nextStatus: AdminReviewStatus } | { ok: false; message: string } {
  const allowed = ALLOWED_REVIEW_MODERATION_ACTIONS[currentStatus];
  if (!allowed.includes(action)) {
    return {
      ok: false,
      message: `Action "${action}" is not allowed from "${currentStatus}" status.`,
    };
  }
  return { ok: true, nextStatus: ACTION_TARGET_STATUS[action] };
}

export function sanitizeModerationReason(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim().replace(/[\u0000-\u001f\u007f]/g, "");
  if (!trimmed) return null;
  return trimmed.slice(0, adminReviewLimits.moderationReasonMax);
}

export function validateOfficialReplyBody(raw: unknown):
  | { ok: true; body: string }
  | { ok: false; message: string } {
  if (typeof raw !== "string") {
    return { ok: false, message: "Official response text is required." };
  }
  const normalized = raw
    .replace(/\r\n/g, "\n")
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "")
    .trim();
  if (normalized.length < adminReviewLimits.replyBodyMin) {
    return {
      ok: false,
      message: `Official response must be at least ${adminReviewLimits.replyBodyMin} characters.`,
    };
  }
  if (normalized.length > adminReviewLimits.replyBodyMax) {
    return {
      ok: false,
      message: `Official response must not exceed ${adminReviewLimits.replyBodyMax} characters.`,
    };
  }
  // Reject HTML angle brackets to ensure clean plain-text official company notes
  if (/[<>]/.test(normalized)) {
    return {
      ok: false,
      message: "Official response must contain plain text only without HTML tags or angle brackets.",
    };
  }
  return { ok: true, body: normalized };
}

export type AdminReviewReplyHistoryItemDto = {
  id: string;
  action: string;
  previousBody: string | null;
  body: string;
  previousVisible: boolean | null;
  visible: boolean;
  actorEmail: string | null;
  changedAt: string;
};

export type AdminReviewReplyDto = {
  id: string;
  authorName: string;
  body: string;
  visible: boolean;
  publishedAt: string | null;
  unpublishedAt: string | null;
  createdByEmail: string | null;
  updatedByEmail: string | null;
  createdAt: string;
  updatedAt: string;
  histories: AdminReviewReplyHistoryItemDto[];
};

export type AdminReviewModerationHistoryItemDto = {
  id: string;
  previousStatus: AdminReviewStatus | null;
  status: AdminReviewStatus;
  reason: string | null;
  actorEmail: string | null;
  changedAt: string;
};

export type AdminReviewVerifiedPurchaseDto = {
  verified: boolean;
  orderReference: string | null;
  paidAt: string | null;
  note: string;
};

export type AdminReviewProductRefDto = {
  id: string;
  name: string;
  slug: string;
  thumbnailUrl: string | null;
  publication: "DRAFT" | "PUBLISHED" | "ARCHIVED";
};

export type AdminReviewListItemDto = {
  id: string;
  displayName: string;
  rating: number;
  title: string | null;
  bodyExcerpt: string;
  status: AdminReviewStatus;
  source: AdminReviewSource;
  submittedAt: string;
  approvedAt: string | null;
  product: AdminReviewProductRefDto;
  hasOfficialReply: boolean;
  officialReplyVisible: boolean;
  verifiedPurchase: boolean;
};

export type AdminReviewDetailDto = {
  id: string;
  displayName: string;
  email: string | null;
  rating: number;
  title: string | null;
  body: string;
  status: AdminReviewStatus;
  source: AdminReviewSource;
  legacyId: string | null;
  privacyPolicyVersion: string | null;
  privacyAcknowledgedAt: string | null;
  originalPublishedAt: string | null;
  approvedAt: string | null;
  createdAt: string;
  product: AdminReviewProductRefDto;
  images: { url: string; alt: string }[];
  verifiedPurchase: AdminReviewVerifiedPurchaseDto;
  moderationHistory: AdminReviewModerationHistoryItemDto[];
  reply: AdminReviewReplyDto | null;
};

export type AdminReviewStatsDto = {
  total: number;
  pending: number;
  approved: number;
  rejected: number;
  hidden: number;
  spam: number;
};

export type AdminReviewListResponseDto = {
  items: AdminReviewListItemDto[];
  stats: AdminReviewStatsDto;
  products: { id: string; name: string; slug: string }[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};
