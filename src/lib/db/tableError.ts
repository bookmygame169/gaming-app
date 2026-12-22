import { NextResponse } from "next/server";

/**
 * The answer to a failed query. When the table itself is missing, it names the
 * migration to run instead of showing the owner a raw database error.
 */
export function tableErrorResponse(message: string, table: string, notSetUp: string) {
  const missing = message.includes(table) && /does not exist|schema cache/i.test(message);
  return NextResponse.json({ error: missing ? notSetUp : message }, { status: 500 });
}
