import { and, desc, eq, type SQL } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db, ensureDbReady } from "@/db/client";
import { auditLogs } from "@/db/schema";

const ALLOWED_ROLES = new Set(["ADMIN", "ENGINEER", "VIEWER"]);

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const roleParam = searchParams.get("role")?.trim().toUpperCase();
  const actionParam = searchParams.get("action")?.trim().toUpperCase();
  const rawLimit = Number(searchParams.get("limit") ?? "50");
  const limit = Number.isFinite(rawLimit) ? Math.min(200, Math.max(1, Math.trunc(rawLimit))) : 50;

  if (roleParam && !ALLOWED_ROLES.has(roleParam)) {
    return NextResponse.json({ error: "Invalid role filter. Use ADMIN, ENGINEER, or VIEWER." }, { status: 400 });
  }

  const conditions: SQL[] = [];
  if (roleParam) conditions.push(eq(auditLogs.role, roleParam));
  if (actionParam) conditions.push(eq(auditLogs.action, actionParam));

  await ensureDbReady();
  const query = db.select().from(auditLogs);
  const rows = await (conditions.length > 0 ? query.where(and(...conditions)) : query)
    .orderBy(desc(auditLogs.id))
    .limit(limit);

  return NextResponse.json({ count: rows.length, auditLogs: rows });
}
