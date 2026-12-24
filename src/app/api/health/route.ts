import { NextResponse } from "next/server";
import { ensureDbReady } from "@/db/client";

export async function GET() {
  await ensureDbReady();
  return NextResponse.json({ status: "ok", runtime: "nextjs-typescript-libsql" });
}
