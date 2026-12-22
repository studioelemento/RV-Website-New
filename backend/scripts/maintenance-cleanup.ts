import { loadEnvFile } from "node:process";
import { getPrisma } from "../src/db/client";
import { runExpiryAndPrivacyCleanup } from "../src/services/maintenance/cleanup";

async function main() {
  if (!process.env.DATABASE_URL) {
    loadEnvFile(".env");
  }
  const db = getPrisma();
  try {
    const summary = await runExpiryAndPrivacyCleanup(db);
    console.log(JSON.stringify(summary, null, 2));
  } finally {
    await db.$disconnect();
  }
}

void main();
