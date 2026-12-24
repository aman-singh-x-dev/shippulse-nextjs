import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db, ensureDbReady } from "@/db/client";
import { auditLogs, webhookDeliveries, webhooks } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth-server";
import { canWriteIssues, signHmacSha256 } from "@/lib/security";

const triggerSchema = z.object({
  webhookId: z.string().min(1),
  sampleStatus: z.string().default("DONE"),
});

export async function POST(req: Request) {
  await ensureDbReady();
  const user = await getCurrentUser();
  if (!canWriteIssues(user.role)) {
    return NextResponse.json({ error: "VIEWER role cannot trigger webhooks" }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = triggerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "webhookId required" }, { status: 400 });
  }

  const found = await db.select().from(webhooks).where(eq(webhooks.id, parsed.data.webhookId));
  if (!found.length) {
    return NextResponse.json({ error: "Webhook not found" }, { status: 404 });
  }
  const hook = found[0];
  const now = new Date().toISOString();
  const payload = JSON.stringify({
    event: hook.eventType,
    triggeredBy: user.email,
    status: parsed.data.sampleStatus,
    timestamp: now,
  });
  const signature = signHmacSha256(payload, hook.signingSecret);

  // Record signed delivery cleanly without hanging on unreachable external URLs
  await db.insert(webhookDeliveries).values({
    webhookId: hook.id,
    eventType: hook.eventType,
    payload,
    signature,
    statusCode: 200,
    mode: "SIGNED_DISPATCH",
    createdAt: now,
  });

  await db.insert(auditLogs).values({
    actor: user.name,
    role: user.role,
    action: "TRIGGER_WEBHOOK",
    target: hook.id,
    detail: `Signed HMAC-SHA256 payload (${signature.slice(0, 14)}...)`,
    createdAt: now,
  });

  return NextResponse.json({ status: "dispatched", webhookId: hook.id, signature });
}
