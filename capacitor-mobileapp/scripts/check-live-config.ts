import { loadEnv } from "vite";
import { apiBaseUrl } from "../src/config";
const env = { ...loadEnv("production", process.cwd(), "VITE_"), ...process.env };
const missing = ["VITE_API_URL", "VITE_ADMIN_URL", "VITE_WEBSITE_URL"].filter(name => !apiBaseUrl(env[name], "production"));
if (missing.length) {
  console.error(`Configure genuine public HTTPS URLs before a live Android build: ${missing.join(", ")}. Demo/emulator builds remain available.`);
  process.exitCode = 1;
} else console.log("Live public URL configuration verified; no credentials printed.");
