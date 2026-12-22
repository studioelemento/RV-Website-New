const headers = { "Cache-Control": "no-store" };

export function success<T>(data: T, status = 200) {
  return Response.json({ ok: true, data }, { status, headers });
}

export function failure(status: number, code: string, message: string, fields?: Record<string, string>) {
  return Response.json({ ok: false, error: { code, message, fields } }, { status, headers });
}
