import { defineConfig } from "vite";
export default defineConfig(({ mode }) => ({
  base: "./",
  define: mode === "emulator" ? { "import.meta.env.VITE_API_URL": JSON.stringify("http://127.0.0.1:3001") } : {},
  server: { fs: { allow: [".."] } },
  build: { target: "es2022", sourcemap: false },
}));
