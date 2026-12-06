import { NextRequest, NextResponse } from "next/server";

export function reply(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export function sameOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  const host = request.headers.get("host");
  const url = request.nextUrl;
  const actual = host ? `${url.protocol}//${host}` : url.origin;
  return request.headers.get("sec-fetch-site") !== "cross-site" && origin === actual;
}

export async function readBody(request: NextRequest, maxBytes = 4096): Promise<unknown> {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder();
  let text = "";
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        return null;
      }
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode());
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

export function isJson(request: NextRequest) {
  return request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() === "application/json";
}
