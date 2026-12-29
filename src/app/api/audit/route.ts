import { and, desc, eq, type SQL } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db, ensureDbReady } from "@/db/client";
import { auditLogs } from "@/db/schema";
import { parseAuditFilters } from "@/lib/validation";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const { role, action, limit, error } = parseAuditFilters(searchParams);

  if (error) {
    return NextResponse.json({ error }, { status: 400 });
  }

  const conditions: SQL[] = [];
  if (role) conditions.push(eq(auditLogs.role, role));
  if (action) conditions.push(eq(auditLogs.action, action));

  await ensureDbReady();
  const query = db.select().from(auditLogs);
  const rows = await (conditions.length > 0 ? query.where(and(...conditions)) : query)
    .orderBy(desc(auditLogs.id))
    .limit(limit);

  return NextResponse.json({ count: rows.length, auditLogs: rows });
}
