import assert from "node:assert/strict";
import { loadEnvFile } from "node:process";
import { getPrisma } from "../src/db/client";
import { recordAdminAuditEvent } from "../src/services/admin/audit";
import type { Prisma } from "../src/generated/prisma/client";

const additions = [
  { name: "DEEDI", image: "", alt: "DEEDI", url: "" },
  { name: "EVM", image: "/clients/evm-source.jpg", alt: "EVM", url: "" },
  { name: "Family Plastics", image: "/clients/family-plastics-source.png", alt: "Family Plastics", url: "" },
  { name: "OKA-Basu’s Metal Technologies", image: "", alt: "OKA-Basu’s Metal Technologies", url: "" },
];
type ClientData = { items: { name: string; image: string; alt?: string; url?: string }[]; [key: string]: unknown };
function append(data: ClientData): ClientData {
  const names = new Set(data.items.map((i) => i.name.toLowerCase()));
  return { ...data, items: [...data.items, ...additions.filter((i) => !names.has(i.name.toLowerCase()))] };
}
async function main() {
  loadEnvFile(".env");
  const url = new URL(process.env.DATABASE_URL ?? "");
  assert(["localhost", "127.0.0.1"].includes(url.hostname) && url.pathname === "/rvbrothers", "Local development database required");
  const db = getPrisma();
  try {
    await db.$transaction(async (tx) => {
      const page = await tx.cmsPage.findUniqueOrThrow({ where: { slug: "home" }, include: { sections: true } });
      const latest = await tx.cmsPageVersion.findUniqueOrThrow({ where: { pageId_version: { pageId: page.id, version: page.publishedVersion } } });
      const snapshot = structuredClone(latest.snapshotJson) as unknown as { sectionKey: string; data: ClientData }[];
      const published = snapshot.find((s) => s.sectionKey === "clients");
      const section = page.sections.find((s) => s.sectionKey === "clients");
      assert(published && section && Array.isArray(published.data.items));
      const next = append(published.data);
      const draft = append(section.draftJson as unknown as ClientData);
      if (JSON.stringify(next) === JSON.stringify(published.data) && JSON.stringify(draft) === JSON.stringify(section.draftJson)) { console.log("Clients already present."); return; }
      published.data = next;
      const version = Math.max(page.draftVersion, page.publishedVersion) + 1;
      const updated = await tx.cmsPage.updateMany({ where: { id: page.id, draftVersion: page.draftVersion, publishedVersion: page.publishedVersion }, data: { draftVersion: version, publishedVersion: version } });
      assert.equal(updated.count, 1, "Concurrent CMS edit detected");
      await tx.cmsPageSection.update({ where: { id: section.id }, data: { draftJson: draft as Prisma.InputJsonValue, publishedJson: next as Prisma.InputJsonValue } });
      await tx.cmsPageVersion.create({ data: { pageId: page.id, version, status: "PUBLISHED", snapshotJson: snapshot as unknown as Prisma.InputJsonValue, note: "Owner-requested additions to client list; unrelated drafts preserved", publishedAt: new Date() } });
      await recordAdminAuditEvent({ eventType: "CMS_CLIENTS_ADDED_BY_OWNER_REQUEST", targetType: "CmsPage", targetRef: "home", outcome: "SUCCESS", metadata: { version, clientCount: next.items.length } }, tx);
      console.log(`Published client list with ${next.items.length} entries; previous version retained.`);
    });
  } finally { await db.$disconnect(); }
}
void main();
