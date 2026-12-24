import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db, ensureDbReady } from "@/db/client";
import { webhooks } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth-server";
import { verifyHmacSha256 } from "@/lib/security";
import { verifyWebhookSchema } from "@/lib/validation";

export async function POST(req: Request) {
  await ensureDbReady();
  await getCurrentUser();

  const body = await req.json().catch(() => null);
  const parsed = verifyWebhookSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid verification payload" }, { status: 400 });
  }

  const found = await db.select().from(webhooks).where(eq(webhooks.id, parsed.data.webhookId));
  if (!found.length) {
    return NextResponse.json({ error: "Webhook sink not found" }, { status: 404 });
  }

  const hook = found[0];
  const valid = verifyHmacSha256(parsed.data.payload, parsed.data.signature, hook.signingSecret);

  return NextResponse.json({
    valid,
    webhookId: hook.id,
    label: hook.label,
    algorithm: "HMAC-SHA256",
    checkedAt: new Date().toISOString(),
  });
}
