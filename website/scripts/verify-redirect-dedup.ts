import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { proxy } from "../src/proxy";

async function main() {
  const originalFetch = globalThis.fetch;
  let requests = 0;
  globalThis.fetch = async () => {
    requests++;
    await new Promise((resolve) => setTimeout(resolve, 20));
    return Response.json({ ok: true, redirects: [{ sourcePath: "/old", targetPath: "/about", statusCode: 308 }] });
  };
  try {
    const results = await Promise.all(Array.from({ length: 8 }, () => proxy(new NextRequest("http://localhost/old"))));
    assert.equal(requests, 1, "concurrent requests share one redirect refresh");
    for (const response of results) {
      assert.equal(response.status, 308);
      assert.equal(response.headers.get("location"), "http://localhost/about");
    }
    await proxy(new NextRequest("http://localhost/old"));
    assert.equal(requests, 1, "existing cache lifetime is retained");
    console.log("Redirect concurrency and behavior checks passed.");
  } finally {
    globalThis.fetch = originalFetch;
  }
}

void main();
