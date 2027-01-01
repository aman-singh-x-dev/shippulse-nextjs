import { NextResponse } from "next/server";
import { db, ensureDbReady } from "@/db/client";
import { webhookDeliveries, webhooks } from "@/db/schema";

export async function GET() {
  await ensureDbReady();
  const [hookRows, deliveryRows] = await Promise.all([
    db.select({ id: webhooks.id, enabled: webhooks.enabled }).from(webhooks),
    db
      .select({ mode: webhookDeliveries.mode, statusCode: webhookDeliveries.statusCode })
      .from(webhookDeliveries),
  ]);

  const enabled = hookRows.filter((h) => h.enabled === 1).length;
  const liveDeliveries = deliveryRows.filter((d) => d.mode === "LIVE").length;
  const simulatedDeliveries = deliveryRows.filter((d) => d.mode === "SIMULATED").length;
  const okDeliveries = deliveryRows.filter((d) => d.statusCode >= 200 && d.statusCode < 300).length;

  return NextResponse.json({
    webhooks: { total: hookRows.length, enabled, disabled: hookRows.length - enabled },
    deliveries: {
      total: deliveryRows.length,
      live: liveDeliveries,
      simulated: simulatedDeliveries,
      ok: okDeliveries,
      failed: deliveryRows.length - okDeliveries,
    },
  });
}
