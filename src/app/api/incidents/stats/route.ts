import { NextResponse } from "next/server";
import { db, ensureDbReady } from "@/db/client";
import { incidents } from "@/db/schema";
import { computeMttrMinutes } from "@/lib/validation";

export async function GET() {
  await ensureDbReady();
  const rows = await db.select().from(incidents);

  const bySeverity = { "SEV-1": 0, "SEV-2": 0, "SEV-3": 0 };
  const byStatus = { OPEN: 0, MITIGATED: 0, RESOLVED: 0 };
  for (const row of rows) {
    if (row.severity in bySeverity) bySeverity[row.severity as keyof typeof bySeverity] += 1;
    if (row.status in byStatus) byStatus[row.status as keyof typeof byStatus] += 1;
  }

  return NextResponse.json({
    total: rows.length,
    mttrMinutes: computeMttrMinutes(rows),
    bySeverity,
    byStatus,
  });
}
