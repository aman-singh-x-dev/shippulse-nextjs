import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db, ensureDbReady } from "@/db/client";
import { auditLogs, issues } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth-server";
import { canManageAdmin, canWriteIssues } from "@/lib/security";
import { patchIssueSchema } from "@/lib/validation";

export async function GET(_req: Request, context: { params: Promise<{ id: string }> }) {
  await ensureDbReady();
  const { id } = await context.params;
  const [issue] = await db.select().from(issues).where(eq(issues.id, id));
  if (!issue) {
    return NextResponse.json({ error: "Issue not found" }, { status: 404 });
  }
  return NextResponse.json({ issue });
}

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  await ensureDbReady();
  const user = await getCurrentUser();
  if (!canWriteIssues(user.role)) {
    return NextResponse.json({ error: "Forbidden: VIEWER cannot update issues" }, { status: 403 });
  }

  const { id } = await context.params;
  const body = await req.json().catch(() => null);
  const parsed = patchIssueSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid update" }, { status: 400 });
  }

  const existing = await db.select().from(issues).where(eq(issues.id, id));
  if (!existing.length) {
    return NextResponse.json({ error: "Issue not found" }, { status: 404 });
  }

  const now = new Date().toISOString();
  await db.update(issues).set({ ...parsed.data, updatedAt: now }).where(eq(issues.id, id));
  await db.insert(auditLogs).values({
    actor: user.name,
    role: user.role,
    action: "UPDATE_ISSUE",
    target: id,
    detail: JSON.stringify(parsed.data),
    createdAt: now,
  });

  const [updated] = await db.select().from(issues).where(eq(issues.id, id));
  return NextResponse.json({ issue: updated });
}

export async function DELETE(_req: Request, context: { params: Promise<{ id: string }> }) {
  await ensureDbReady();
  const user = await getCurrentUser();
  if (!canManageAdmin(user.role)) {
    return NextResponse.json({ error: "Forbidden: Only ADMIN can delete issues" }, { status: 403 });
  }
  const { id } = await context.params;
  const existing = await db.select().from(issues).where(eq(issues.id, id));
  if (!existing.length) {
    return NextResponse.json({ error: "Issue not found" }, { status: 404 });
  }
  await db.delete(issues).where(eq(issues.id, id));
  await db.insert(auditLogs).values({
    actor: user.name,
    role: user.role,
    action: "DELETE_ISSUE",
    target: id,
    detail: existing[0].title,
    createdAt: new Date().toISOString(),
  });
  return NextResponse.json({ deleted: id });
}
