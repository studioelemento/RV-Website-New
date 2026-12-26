import "server-only";
import { readFile } from "node:fs/promises";
import { JWT } from "google-auth-library";

export type FcmNotice = { token: string; title: string; body: string; data: { kind: string; recordId: string; eventId: string } };
export type FcmResult = { status: "accepted"; id: string } | { status: "unregistered" };
export type FcmSender = (notice: FcmNotice) => Promise<FcmResult>;
export function fcmMessage(notice: FcmNotice) {
  return { token: notice.token, notification: { title: notice.title, body: notice.body }, data: notice.data, android: { priority: "HIGH", ttl: "3600s", restricted_package_name: "com.rvbrothers.admin.capacitor", notification: { channel_id: "admin-activity", icon: "ic_stat_rv_notification", color: "#14695b", default_sound: true, tag: notice.data.eventId } } };
}
let auth: { client: JWT; projectId: string; file: string } | undefined;
export const sendCapacitorPush: FcmSender = async notice => {
  if (process.env.ENABLE_ADMIN_FCM_PUSH !== "true") throw new Error("FCM_DISABLED");
  const file = process.env.ADMIN_FCM_SERVICE_ACCOUNT_FILE;
  const projectId = process.env.ADMIN_FCM_PROJECT_ID;
  if (!file || !projectId || !/^[a-z][a-z0-9-]{4,62}$/.test(projectId)) throw new Error("FCM_NOT_CONFIGURED");
  if (!auth || auth.file !== file || auth.projectId !== projectId) {
    const raw = await readFile(file, "utf8");
    if (raw.length > 65536) throw new Error("FCM_CONFIGURATION_INVALID");
    const account = JSON.parse(raw) as { type?: string; project_id?: string; client_email?: string; private_key?: string };
    if (account.type !== "service_account" || account.project_id !== projectId || !account.client_email || !account.private_key) throw new Error("FCM_CONFIGURATION_INVALID");
    auth = { file, projectId, client: new JWT({ email: account.client_email, key: account.private_key, scopes: ["https://www.googleapis.com/auth/firebase.messaging"], transporterOptions: { timeout: 15000, retry: false } }) };
  }
  try {
    const { token } = await auth.client.getAccessToken();
    if (!token) throw new Error("FCM_AUTH_UNAVAILABLE");
    const response = await fetch(`https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ message: fcmMessage(notice) }), signal: AbortSignal.timeout(15000) });
    const result = await response.json() as { name?: string; error?: { details?: { errorCode?: string }[] } };
    if (result.error?.details?.some(item => item.errorCode === "UNREGISTERED")) return { status: "unregistered" };
    if (!response.ok || !result.name) throw new Error("FCM_SUBMISSION_UNAVAILABLE");
    return { status: "accepted", id: result.name };
  } catch {
    throw new Error("FCM_SUBMISSION_UNAVAILABLE");
  }
};
