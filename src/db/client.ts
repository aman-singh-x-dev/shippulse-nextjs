import fs from "node:fs";
import path from "node:path";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { count } from "drizzle-orm";
import * as schema from "./schema";
import { signHmacSha256 } from "../lib/security";

const dataDir = path.resolve(process.cwd(), "data");
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbUrl = process.env.DATABASE_URL || `file:${path.join(dataDir, "shippulse.db").replace(/\\/g, "/")}`;
const client = createClient({ url: dbUrl });
export const db = drizzle(client, { schema });

let initPromise: Promise<void> | null = null;

async function createTables(): Promise<void> {
  await client.executeMultiple(`
    CREATE TABLE IF NOT EXISTS issues (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      status TEXT NOT NULL,
      priority TEXT NOT NULL,
      assignee TEXT NOT NULL,
      sprint TEXT NOT NULL,
      story_points INTEGER NOT NULL DEFAULT 3,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS incidents (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      service TEXT NOT NULL,
      severity TEXT NOT NULL,
      status TEXT NOT NULL,
      root_cause TEXT NOT NULL,
      opened_at TEXT NOT NULL,
      resolved_at TEXT
    );
    CREATE TABLE IF NOT EXISTS webhooks (
      id TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      target_url TEXT NOT NULL,
      event_type TEXT NOT NULL,
      signing_secret TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS webhook_deliveries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      webhook_id TEXT NOT NULL,
      event_type TEXT NOT NULL,
      payload TEXT NOT NULL,
      signature TEXT NOT NULL,
      status_code INTEGER NOT NULL,
      mode TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor TEXT NOT NULL,
      role TEXT NOT NULL,
      action TEXT NOT NULL,
      target TEXT NOT NULL,
      detail TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);
}

export async function seedWorkspace(force = false): Promise<void> {
  await createTables();
  const [{ value: existing }] = await db.select({ value: count() }).from(schema.issues);
  if (!force && existing > 0) return;

  if (force) {
    await db.delete(schema.issues);
    await db.delete(schema.incidents);
    await db.delete(schema.webhooks);
    await db.delete(schema.webhookDeliveries);
    await db.delete(schema.auditLogs);
  }

  const now = new Date();
  const isoAgo = (mins: number) => new Date(now.getTime() - mins * 60_000).toISOString();

  await db.insert(schema.issues).values([
    {
      id: "ISS-101",
      title: "Enforce constant-time HMAC verification on Razorpay webhooks",
      description: "Verify raw body bytes against X-Razorpay-Signature before mutating order state.",
      status: "DONE",
      priority: "URGENT",
      assignee: "Aman Singh",
      sprint: "Sprint 14",
      storyPoints: 5,
      createdAt: isoAgo(1800),
      updatedAt: isoAgo(320),
    },
    {
      id: "ISS-102",
      title: "Implement sliding-window rate limiter on /api/query",
      description: "Protect expensive hybrid retrieval routes with 60 req/min per API key.",
      status: "IN_REVIEW",
      priority: "HIGH",
      assignee: "Riya Deshmukh",
      sprint: "Sprint 14",
      storyPoints: 5,
      createdAt: isoAgo(1440),
      updatedAt: isoAgo(95),
    },
    {
      id: "ISS-103",
      title: "Add PSI covariate drift alert hook into telemetry worker",
      description: "Emit webhook event when max feature PSI exceeds 0.25 across 60-event window.",
      status: "IN_PROGRESS",
      priority: "HIGH",
      assignee: "Aman Singh",
      sprint: "Sprint 14",
      storyPoints: 8,
      createdAt: isoAgo(900),
      updatedAt: isoAgo(45),
    },
    {
      id: "ISS-104",
      title: "Add ZipSlip containment check on archive extraction endpoint",
      description: "Resolve normalized member path and assert containment inside extraction root.",
      status: "DONE",
      priority: "URGENT",
      assignee: "Riya Deshmukh",
      sprint: "Sprint 14",
      storyPoints: 3,
      createdAt: isoAgo(2400),
      updatedAt: isoAgo(600),
    },
    {
      id: "ISS-105",
      title: "Add p95 latency histograms to admin release dashboard",
      description: "Compute sorted quantile latency across evaluation runs and store snapshot.",
      status: "BACKLOG",
      priority: "MEDIUM",
      assignee: "Aman Singh",
      sprint: "Sprint 14",
      storyPoints: 3,
      createdAt: isoAgo(500),
      updatedAt: isoAgo(500),
    },
  ]);

  await db.insert(schema.incidents).values([
    {
      id: "INC-201",
      title: "Vite devDependencies omitted during NODE_ENV=production build",
      service: "travelworld-web",
      severity: "SEV-1",
      status: "RESOLVED",
      rootCause: "Passed --include=dev during client build step and updated root healthCheckPath.",
      openedAt: isoAgo(420),
      resolvedAt: isoAgo(398),
    },
    {
      id: "INC-202",
      title: "SQLite write lock contention when auditing inside open transaction",
      service: "gem-compliance-api",
      severity: "SEV-2",
      status: "RESOLVED",
      rootCause: "Moved audit insert onto same SQLite transaction with contextlib connection closing.",
      openedAt: isoAgo(280),
      resolvedAt: isoAgo(246),
    },
    {
      id: "INC-203",
      title: "Upstream checkout latency p95 elevated in Mumbai edge",
      service: "payments-gateway",
      severity: "SEV-2",
      status: "OPEN",
      rootCause: "Investigating connection pool saturation during evening UPI burst.",
      openedAt: isoAgo(52),
      resolvedAt: null,
    },
  ]);

  const webhookId = "WH-01";
  const secret = "whsec_shippulse_demo_signing_key";
  await db.insert(schema.webhooks).values({
    id: webhookId,
    label: "Ops Incident & Release Sink",
    targetUrl: "https://httpbin.org/post",
    eventType: "issue.updated",
    signingSecret: secret,
    enabled: 1,
    createdAt: isoAgo(1200),
  });

  const samplePayload = JSON.stringify({
    event: "issue.updated",
    issueId: "ISS-101",
    status: "DONE",
    timestamp: isoAgo(320),
  });
  await db.insert(schema.webhookDeliveries).values({
    webhookId,
    eventType: "issue.updated",
    payload: samplePayload,
    signature: signHmacSha256(samplePayload, secret),
    statusCode: 200,
    mode: "SIMULATED",
    createdAt: isoAgo(320),
  });

  await db.insert(schema.auditLogs).values({
    actor: "Aman Singh",
    role: "ADMIN",
    action: "SEED_WORKSPACE",
    target: "Sprint 14",
    detail: "Initialized sprint issues, incident MTTR ledger, and signed webhook endpoints.",
    createdAt: isoAgo(1800),
  });
}

export async function ensureDbReady(): Promise<void> {
  if (!initPromise) {
    initPromise = seedWorkspace(false).catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  await initPromise;
}
