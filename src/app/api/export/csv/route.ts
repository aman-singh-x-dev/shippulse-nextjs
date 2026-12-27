import { desc } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db, ensureDbReady } from "@/db/client";
import { auditLogs, incidents, issues } from "@/db/schema";
import { toCsv } from "@/lib/export";

const ISSUE_HEADERS = [
  "id",
  "title",
  "status",
  "priority",
  "assignee",
  "sprint",
  "storyPoints",
  "createdAt",
  "updatedAt",
] as const;

const INCIDENT_HEADERS = [
  "id",
  "title",
  "service",
  "severity",
  "status",
  "rootCause",
  "openedAt",
  "resolvedAt",
] as const;

const AUDIT_HEADERS = ["id", "actor", "role", "action", "target", "detail", "createdAt"] as const;

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const kind = searchParams.get("type") ?? "issues";

  await ensureDbReady();

  let csv: string;
  if (kind === "issues") {
    const rows = await db.select().from(issues).orderBy(desc(issues.updatedAt));
    csv = toCsv(ISSUE_HEADERS, rows);
  } else if (kind === "incidents") {
    const rows = await db.select().from(incidents).orderBy(desc(incidents.openedAt));
    csv = toCsv(INCIDENT_HEADERS, rows);
  } else if (kind === "audit") {
    const rows = await db.select().from(auditLogs).orderBy(desc(auditLogs.id)).limit(200);
    csv = toCsv(AUDIT_HEADERS, rows);
  } else {
    return NextResponse.json(
      { error: "Invalid export type. Use issues, incidents, or audit." },
      { status: 400 }
    );
  }

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="shippulse-${kind}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
