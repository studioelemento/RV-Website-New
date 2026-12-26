import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { loadEnv } from "vite";
import { apiBaseUrl } from "../src/config";
const mode = process.argv[2];
if (!["production", "demo", "emulator"].includes(mode)) throw new Error("Unknown build mode");
const env = { ...loadEnv(mode, process.cwd(), "VITE_"), ...process.env };
writeFileSync("dist/workspace-build.json", JSON.stringify({ mode, publicHttpsConfigured: ["VITE_API_URL", "VITE_ADMIN_URL", "VITE_WEBSITE_URL"].every(key => !!apiBaseUrl(env[key], "production")) }));
mkdirSync("dist/licenses", { recursive: true });
copyFileSync("src/assets/inter-OFL.txt", "dist/licenses/inter-OFL.txt");
for (const name of ["react", "react-dom", "lucide-react", "@capacitor/core", "@capacitor/android", "@capacitor/app", "@capacitor/browser", "@capacitor/push-notifications", "@aparajita/capacitor-secure-storage"]) {
  copyFileSync(`node_modules/${name}/LICENSE`, `dist/licenses/${name.replace("@", "").replace("/", "-")}.LICENSE.txt`);
}
