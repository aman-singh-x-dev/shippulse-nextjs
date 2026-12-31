import { NextResponse } from "next/server";
import { db, ensureDbReady } from "@/db/client";
import { auditLogs, incidents, issues, webhooks } from "@/db/schema";

export async function GET() {
  await ensureDbReady();
  const [issueRows, incidentRows, webhookRows, auditRows] = await Promise.all([
    db.select({ id: issues.id }).from(issues),
    db.select({ id: incidents.id }).from(incidents),
    db.select({ id: webhooks.id }).from(webhooks),
    db.select({ id: auditLogs.id }).from(auditLogs),
  ]);
  return NextResponse.json({
    status: "ok",
    runtime: "nextjs-typescript-libsql",
    counts: {
      issues: issueRows.length,
      incidents: incidentRows.length,
      webhooks: webhookRows.length,
      auditLogs: auditRows.length,
    },
  });
}
