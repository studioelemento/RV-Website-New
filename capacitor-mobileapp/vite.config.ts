import { existsSync } from "node:fs";
import { defineConfig } from "vite";
const pushConfigured = existsSync(new URL("./android/app/google-services.json", import.meta.url));
export default defineConfig(({ mode }) => ({
  base: "./",
  define: {
    "import.meta.env.VITE_PUSH_CONFIGURED": JSON.stringify(pushConfigured ? "true" : "false"),
    ...(mode === "emulator" ? { "import.meta.env.VITE_API_URL": JSON.stringify("http://127.0.0.1:3001") } : {}),
  },
  server: { fs: { allow: [".."] } },
  build: { target: "es2022", sourcemap: false },
}));
