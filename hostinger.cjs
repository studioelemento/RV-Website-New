// Hostinger's Node entry runs at the repository root. Resolve Next from the
// selected workspace, including installations where npm did not hoist it.
const { createServer } = require("node:http");
const { createRequire } = require("node:module");
const path = require("node:path");

async function main() {
  const workspace = process.env.RVB_APP;
  if (!["website", "admin", "backend"].includes(workspace)) {
    throw new Error("Set RVB_APP to website, admin or backend.");
  }
  const port = Number(process.env.PORT || 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("Invalid hosting port.");
  }
  const dir = path.join(__dirname, workspace);
  process.chdir(dir);
  process.env.NODE_ENV = "production";
  const next = createRequire(path.join(dir, "package.json"))("next");
  const hostname = "0.0.0.0";
  const app = next({ dir, dev: false, hostname, port });
  await app.prepare();
  const handler = app.getRequestHandler();
  const server = createServer((req, res) => {
    handler(req, res).catch(() => {
      console.error("Request handling failed.");
      if (!res.headersSent) res.writeHead(500);
      res.end();
    });
  });
  server.on("error", error => {
    console.error("Server failed to listen:", error.code);
    process.exitCode = 1;
    void app.close();
  });
  server.listen(port, hostname, () => console.log(`RV Brothers ${workspace} ready on port ${port}`));
}

main().catch(() => {
  console.error("Startup failed. Check RVB_APP, PORT, workspace dependencies and the selected build output.");
  process.exitCode = 1;
});
