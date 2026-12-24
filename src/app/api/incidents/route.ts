import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { db, ensureDbReady } from "@/db/client";
import { auditLogs, incidents } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth-server";
import { canWriteIssues } from "@/lib/security";
import { createIncidentSchema } from "@/lib/validation";

export async function POST(req: Request) {
  await ensureDbReady();
  const user = await getCurrentUser();
  if (!canWriteIssues(user.role)) {
    return NextResponse.json({ error: "VIEWER role cannot declare incidents" }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = createIncidentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid incident payload" }, { status: 400 });
  }

  const now = new Date().toISOString();
  const id = `INC-${crypto.randomInt(300, 9999)}`;
  const row = {
    id,
    title: parsed.data.title,
    service: parsed.data.service,
    severity: parsed.data.severity,
    status: "OPEN",
    rootCause: parsed.data.rootCause,
    openedAt: now,
    resolvedAt: null,
  };

  await db.insert(incidents).values(row);
  await db.insert(auditLogs).values({
    actor: user.name,
    role: user.role,
    action: "DECLARE_INCIDENT",
    target: id,
    detail: `${row.severity} on ${row.service}: ${row.title}`,
    createdAt: now,
  });

  return NextResponse.json({ incident: row }, { status: 201 });
}
