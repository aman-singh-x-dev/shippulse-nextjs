import { desc } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db, ensureDbReady } from "@/db/client";
import { auditLogs, incidents, issues } from "@/db/schema";

export async function GET() {
  await ensureDbReady();
  const [issueRows, incidentRows, auditRows] = await Promise.all([
    db.select().from(issues).orderBy(desc(issues.updatedAt)),
    db.select().from(incidents).orderBy(desc(incidents.openedAt)),
    db.select().from(auditLogs).orderBy(desc(auditLogs.id)).limit(200),
  ]);

  return new NextResponse(
    JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        counts: {
          issues: issueRows.length,
          incidents: incidentRows.length,
          auditLogs: auditRows.length,
        },
        issues: issueRows,
        incidents: incidentRows,
        auditLogs: auditRows,
      },
      null,
      2
    ),
    {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": 'attachment; filename="shippulse-backup.json"',
        "Cache-Control": "no-store",
      },
    }
  );
}
