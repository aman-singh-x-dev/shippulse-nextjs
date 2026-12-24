import { desc } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db, ensureDbReady } from "@/db/client";
import { auditLogs, incidents, issues, webhookDeliveries, webhooks } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth-server";
import { computeMttrMinutes } from "@/lib/validation";

export async function GET() {
  await ensureDbReady();
  const user = await getCurrentUser();
  const [issueRows, incidentRows, webhookRows, deliveryRows, auditRows] = await Promise.all([
    db.select().from(issues).orderBy(desc(issues.updatedAt)),
    db.select().from(incidents).orderBy(desc(incidents.openedAt)),
    db.select().from(webhooks).orderBy(desc(webhooks.createdAt)),
    db.select().from(webhookDeliveries).orderBy(desc(webhookDeliveries.id)).limit(25),
    db.select().from(auditLogs).orderBy(desc(auditLogs.id)).limit(30),
  ]);

  const totalPoints = issueRows.reduce((s, i) => s + i.storyPoints, 0);
  const donePoints = issueRows.filter((i) => i.status === "DONE").reduce((s, i) => s + i.storyPoints, 0);
  const openIncidents = incidentRows.filter((i) => i.status !== "RESOLVED").length;
  const mttrMinutes = computeMttrMinutes(incidentRows);

  return NextResponse.json({
    user,
    kpis: {
      totalIssues: issueRows.length,
      donePoints,
      totalPoints,
      openIncidents,
      mttrMinutes,
      webhooksCount: webhookRows.length,
    },
    issues: issueRows,
    incidents: incidentRows,
    webhooks: webhookRows.map((w) => ({
      ...w,
      signingSecretMasked: `${w.signingSecret.slice(0, 12)}...`,
    })),
    deliveries: deliveryRows,
    auditLogs: auditRows,
  });
}
