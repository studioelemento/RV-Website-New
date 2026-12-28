/** HTTP is restricted to explicit emulator builds talking to this computer. */
export function apiBaseUrl(raw: unknown, mode: string): string | null {
  if (typeof raw !== "string") return null;
  try {
    const url = new URL(raw);
    if (url.username || url.password || url.hash || url.search || url.hostname.endsWith(".invalid")) return null;
    const localTest = mode === "emulator" && url.protocol === "http:" && ["127.0.0.1", "10.0.2.2", "localhost"].includes(url.hostname);
    return url.protocol === "https:" || localTest ? url.href.replace(/\/$/, "") : null;
  } catch { return null; }
}
