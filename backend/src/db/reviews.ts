import "server-only";
import { getPrisma } from "@/db/client";
import { Prisma } from "@/generated/prisma/client";
import { recordMobileEvent } from "@/services/mobile/events";

type PersistReviewInput = {
  productId: string;
  displayName: string;
  email: string;
  rating: number;
  title: string | null;
  body: string;
  submissionKey: string;
  payloadHash: string;
  duplicateKey: string;
  privacyAcknowledgedAt: Date;
  privacyPolicyVersion: string;
};

export async function persistProductReview(data: PersistReviewInput) {
  const prisma = getPrisma();
  try {
    await prisma.$transaction(async (tx) => {
      const created = await tx.productReview.create({
      data: {
        productId: data.productId,
        displayName: data.displayName,
        email: data.email,
        rating: data.rating,
        title: data.title,
        body: data.body,
        status: "PENDING",
        source: "WEBSITE",
        submissionKey: data.submissionKey,
        payloadHash: data.payloadHash,
        duplicateKey: data.duplicateKey,
        privacyAcknowledgedAt: data.privacyAcknowledgedAt,
        privacyPolicyVersion: data.privacyPolicyVersion,
        originalPublishedAt: null,
        approvedAt: null,
        moderationHistory: {
          create: {
            previousStatus: null,
            status: "PENDING",
            reason: "Submitted via website product review form.",
          },
        },
      },
      select: { id: true },
      });
      await recordMobileEvent(tx, "reviews", created.id, `review:${created.id}:created`);
    });
    return { kind: "created" } as const;
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") {
      throw error;
    }

    const previous = await prisma.productReview.findUnique({
      where: { submissionKey: data.submissionKey },
      select: { payloadHash: true },
    });
    if (previous?.payloadHash === data.payloadHash) {
      return { kind: "replayed" } as const;
    }
    if (
      previous
      || await prisma.productReview.findUnique({
        where: { duplicateKey: data.duplicateKey },
        select: { id: true },
      })
    ) {
      return { kind: "duplicate" } as const;
    }

    throw error;
  }
}
