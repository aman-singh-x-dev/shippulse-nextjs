import { NextResponse } from "next/server";
import { db, ensureDbReady } from "@/db/client";
import { issues } from "@/db/schema";

export async function GET() {
  await ensureDbReady();
  const rows = await db.select().from(issues);

  const byStatus = { BACKLOG: 0, IN_PROGRESS: 0, IN_REVIEW: 0, DONE: 0 };
  const byPriority = { LOW: 0, MEDIUM: 0, HIGH: 0, URGENT: 0 };
  let totalPoints = 0;
  let donePoints = 0;

  for (const row of rows) {
    if (row.status in byStatus) byStatus[row.status as keyof typeof byStatus] += 1;
    if (row.priority in byPriority) byPriority[row.priority as keyof typeof byPriority] += 1;
    totalPoints += row.storyPoints;
    if (row.status === "DONE") donePoints += row.storyPoints;
  }

  return NextResponse.json({ total: rows.length, totalPoints, donePoints, byStatus, byPriority });
}
