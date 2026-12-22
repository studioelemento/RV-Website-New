import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { getPrisma } from "@/db/client";

const publicFields = { reference: true, payloadHash: true } as const;

export async function persistEnquiry(data: Prisma.EnquiryCreateInput) {
  const prisma = getPrisma();
  try {
    const record = await prisma.enquiry.create({
      data: { ...data, statusHistory: { create: { status: "NEW" } } },
      select: { reference: true },
    });
    return { kind: "created", reference: record.reference } as const;
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error;

    const previous = await prisma.enquiry.findUnique({
      where: { submissionKey: data.submissionKey },
      select: publicFields,
    });
    if (previous?.payloadHash === data.payloadHash) {
      return { kind: "replayed", reference: previous.reference } as const;
    }
    if (previous || await prisma.enquiry.findUnique({
      where: { duplicateKey: data.duplicateKey },
      select: { id: true },
    })) return { kind: "duplicate" } as const;

    // A unique reference collision is treated as a retriable storage error.
    throw error;
  }
}
