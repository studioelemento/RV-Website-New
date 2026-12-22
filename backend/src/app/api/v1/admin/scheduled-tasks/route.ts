import { guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { adminFailure, adminSuccess } from "@/http/admin-catalogue";
import { getScheduledJobsStatusDto, runScheduledJob, SCHEDULED_JOB_DEFINITIONS, type ScheduledJobName } from "@/services/maintenance/jobs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const blocked = guardAdminRequest(request, false);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "scheduled_tasks.read");
  if (!auth.ok) return auth.response;
  return adminSuccess({ jobs: await getScheduledJobsStatusDto() });
}

export async function POST(request: Request) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "integrations.manage");
  if (!auth.ok) return auth.response;
  const body = (await request.json()) as { jobName: ScheduledJobName };
  if (!SCHEDULED_JOB_DEFINITIONS.some((d) => d.jobName === body.jobName)) {
    return adminFailure(400, "INVALID_JOB", "Unknown scheduled job name.");
  }
  return adminSuccess(await runScheduledJob(body.jobName));
}
