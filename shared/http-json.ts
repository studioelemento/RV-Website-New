type ReadResult = { ok: true; data: unknown } | {
  ok: false;
  status: 400 | 413 | 415;
  code: string;
  message: string;
};

export async function readBoundedJson(request: Request, maxBytes: number): Promise<ReadResult> {
  const tooLarge = { ok: false, status: 413, code: "REQUEST_TOO_LARGE", message: "The request is too large." } as const;
  const invalid = { ok: false, status: 400, code: "INVALID_JSON", message: "The request must contain valid JSON." } as const;
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return { ok: false, status: 415, code: "UNSUPPORTED_CONTENT_TYPE", message: "Send the request as JSON." };
  }
  if (Number(request.headers.get("content-length")) > maxBytes) return tooLarge;
  if (!request.body) return invalid;

  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0;
  let text = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        void reader.cancel().catch(() => undefined);
        return tooLarge;
      }
      text += decoder.decode(value, { stream: true });
    }
    return { ok: true, data: JSON.parse(text + decoder.decode()) };
  } catch {
    return invalid;
  } finally {
    reader.releaseLock();
  }
}
