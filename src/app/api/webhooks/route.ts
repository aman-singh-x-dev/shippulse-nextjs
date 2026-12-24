import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { db, ensureDbReady } from "@/db/client";
import { auditLogs, webhooks } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth-server";
import { canManageAdmin } from "@/lib/security";
import { createWebhookSchema } from "@/lib/validation";

export async function POST(req: Request) {
  await ensureDbReady();
  const user = await getCurrentUser();
  if (!canManageAdmin(user.role)) {
    return NextResponse.json({ error: "Forbidden: Only ADMIN can register webhook sinks" }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = createWebhookSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid webhook URL" }, { status: 400 });
  }

  const now = new Date().toISOString();
  const id = `WH-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
  const signingSecret = `whsec_${crypto.randomBytes(16).toString("hex")}`;
  const row = {
    id,
    label: parsed.data.label,
    targetUrl: parsed.data.targetUrl,
    eventType: parsed.data.eventType,
    signingSecret,
    enabled: 1,
    createdAt: now,
  };

  await db.insert(webhooks).values(row);
  await db.insert(auditLogs).values({
    actor: user.name,
    role: user.role,
    action: "REGISTER_WEBHOOK",
    target: id,
    detail: `${row.label} (${row.eventType})`,
    createdAt: now,
  });

  return NextResponse.json({ webhook: { ...row, signingSecretMasked: `${signingSecret.slice(0, 12)}...` } }, { status: 201 });
}
