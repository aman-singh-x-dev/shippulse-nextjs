import { desc } from "drizzle-orm";
import { db, ensureDbReady } from "@/db/client";
import { auditLogs, incidents, issues, webhookDeliveries, webhooks } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth-server";
import { computeMttrMinutes } from "@/lib/validation";
import WorkspaceClient, { type WorkspacePayload } from "@/components/WorkspaceClient";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  await ensureDbReady();
  const user = await getCurrentUser();
  const [issueRows, incidentRows, webhookRows, deliveryRows, auditRows] = await Promise.all([
    db.select().from(issues).orderBy(desc(issues.updatedAt)),
    db.select().from(incidents).orderBy(desc(incidents.openedAt)),
    db.select().from(webhooks).orderBy(desc(webhooks.createdAt)),
    db.select().from(webhookDeliveries).orderBy(desc(webhookDeliveries.id)).limit(25),
    db.select().from(auditLogs).orderBy(desc(auditLogs.id)).limit(30),
  ]);

  const initial: WorkspacePayload = {
    user,
    kpis: {
      totalIssues: issueRows.length,
      donePoints: issueRows.filter((i) => i.status === "DONE").reduce((s, i) => s + i.storyPoints, 0),
      totalPoints: issueRows.reduce((s, i) => s + i.storyPoints, 0),
      openIncidents: incidentRows.filter((i) => i.status !== "RESOLVED").length,
      mttrMinutes: computeMttrMinutes(incidentRows),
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
  };

  return <WorkspaceClient initial={initial} />;
}
