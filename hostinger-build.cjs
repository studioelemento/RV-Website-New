// Hostinger's Next.js / Other presets often only offer `npm run build`.
// Select the workspace from RVB_APP so each Cloud app builds only itself.
const { spawnSync } = require("node:child_process");

const workspace = process.env.RVB_APP;
const allowed = new Set(["website", "admin", "backend"]);

const args = allowed.has(workspace)
  ? ["run", "build", "--workspace", workspace]
  : ["run", "build", "--workspaces"];

if (!allowed.has(workspace)) {
  console.warn(
    "[hostinger-build] RVB_APP is missing or invalid; building all workspaces. Set RVB_APP to website, admin, or backend.",
  );
} else {
  console.log(`[hostinger-build] Building workspace: ${workspace}`);
}

const result = spawnSync("npm", args, {
  stdio: "inherit",
  shell: process.platform === "win32",
  env: process.env,
});

process.exit(result.status === null ? 1 : result.status);
