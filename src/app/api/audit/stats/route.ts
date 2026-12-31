import { NextResponse } from "next/server";
import { db, ensureDbReady } from "@/db/client";
import { auditLogs } from "@/db/schema";

export async function GET() {
  await ensureDbReady();
  const rows = await db.select({ role: auditLogs.role, action: auditLogs.action }).from(auditLogs);
  const byRole: Record<string, number> = {};
  const byAction: Record<string, number> = {};

  for (const row of rows) {
    byRole[row.role] = (byRole[row.role] ?? 0) + 1;
    byAction[row.action] = (byAction[row.action] ?? 0) + 1;
  }

  return NextResponse.json({ total: rows.length, byRole, byAction });
}
