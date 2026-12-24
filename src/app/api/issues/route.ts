import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { db, ensureDbReady } from "@/db/client";
import { auditLogs, issues } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth-server";
import { canWriteIssues } from "@/lib/security";
import { createIssueSchema } from "@/lib/validation";

export async function POST(req: Request) {
  await ensureDbReady();
  const user = await getCurrentUser();
  if (!canWriteIssues(user.role)) {
    return NextResponse.json({ error: "VIEWER role is read-only. Switch to ENGINEER or ADMIN." }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = createIssueSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Validation failed" }, { status: 400 });
  }

  const now = new Date().toISOString();
  const id = `ISS-${crypto.randomInt(200, 9999)}`;
  const row = {
    id,
    ...parsed.data,
    createdAt: now,
    updatedAt: now,
  };

  await db.insert(issues).values(row);
  await db.insert(auditLogs).values({
    actor: user.name,
    role: user.role,
    action: "CREATE_ISSUE",
    target: id,
    detail: `${row.priority} • ${row.title}`,
    createdAt: now,
  });

  return NextResponse.json({ issue: row }, { status: 201 });
}
