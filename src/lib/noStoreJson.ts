import { NextResponse } from "next/server";

/** A JSON answer that must always be fresh: never kept by a browser or proxy. */
export function noStoreJson(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}
