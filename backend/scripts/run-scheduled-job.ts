import { existsSync } from "node:fs";
import path from "node:path";
import { loadEnvFile } from "node:process";
import { getPrisma } from "../src/db/client";
import { runScheduledJob, SCHEDULED_JOB_DEFINITIONS, type ScheduledJobName } from "../src/services/maintenance/jobs";

const envPath = path.join(process.cwd(), ".env");
if (existsSync(envPath)) loadEnvFile(envPath);

async function main() {
  const jobName = process.argv[2]?.trim() as ScheduledJobName | undefined;
  const valid = new Set<string>(SCHEDULED_JOB_DEFINITIONS.map((d) => d.jobName));
  if (!jobName || !valid.has(jobName)) {
    console.error(`Usage: run-scheduled-job.ts <${Array.from(valid).join("|")}>`);
    process.exit(1);
  }
  const db = getPrisma();
  try {
    const res = await runScheduledJob(jobName, db);
    console.log(JSON.stringify({ jobName, ...res }));
    if (!res.ok) process.exit(1);
  } finally {
    await db.$disconnect();
  }
}

main().catch((err) => {
  console.error("Scheduled job failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
