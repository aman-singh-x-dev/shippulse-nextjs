import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db, ensureDbReady } from "@/db/client";
import { auditLogs, incidents } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth-server";
import { canWriteIssues } from "@/lib/security";
import { patchIncidentSchema } from "@/lib/validation";

export async function GET(_req: Request, context: { params: Promise<{ id: string }> }) {
  await ensureDbReady();
  const { id } = await context.params;
  const [incident] = await db.select().from(incidents).where(eq(incidents.id, id));
  if (!incident) {
    return NextResponse.json({ error: "Incident not found" }, { status: 404 });
  }
  return NextResponse.json({ incident });
}

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  await ensureDbReady();
  const user = await getCurrentUser();
  if (!canWriteIssues(user.role)) {
    return NextResponse.json({ error: "VIEWER role cannot resolve incidents" }, { status: 403 });
  }

  const { id } = await context.params;
  const body = await req.json().catch(() => null);
  const parsed = patchIncidentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid update" }, { status: 400 });
  }

  const existing = await db.select().from(incidents).where(eq(incidents.id, id));
  if (!existing.length) {
    return NextResponse.json({ error: "Incident not found" }, { status: 404 });
  }

  const now = new Date().toISOString();
  const nextStatus = parsed.data.status ?? existing[0].status;
  const resolvedAt = nextStatus === "RESOLVED" ? (existing[0].resolvedAt ?? now) : null;
  await db
    .update(incidents)
    .set({
      status: nextStatus,
      ...(parsed.data.rootCause !== undefined ? { rootCause: parsed.data.rootCause } : {}),
      resolvedAt,
    })
    .where(eq(incidents.id, id));

  const changes: string[] = [];
  if (parsed.data.status !== undefined) changes.push(`Status -> ${nextStatus}`);
  if (parsed.data.rootCause !== undefined) changes.push("Updated root-cause notes");

  await db.insert(auditLogs).values({
    actor: user.name,
    role: user.role,
    action: "UPDATE_INCIDENT",
    target: id,
    detail: changes.join(" • ") || `Status -> ${nextStatus}`,
    createdAt: now,
  });

  const [updated] = await db.select().from(incidents).where(eq(incidents.id, id));
  return NextResponse.json({ incident: updated });
}
