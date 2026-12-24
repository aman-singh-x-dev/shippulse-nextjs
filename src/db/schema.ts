import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const issues = sqliteTable("issues", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  status: text("status").notNull(), // BACKLOG | IN_PROGRESS | IN_REVIEW | DONE
  priority: text("priority").notNull(), // LOW | MEDIUM | HIGH | URGENT
  assignee: text("assignee").notNull(),
  sprint: text("sprint").notNull(),
  storyPoints: integer("story_points").notNull().default(3),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const incidents = sqliteTable("incidents", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  service: text("service").notNull(),
  severity: text("severity").notNull(), // SEV-1 | SEV-2 | SEV-3
  status: text("status").notNull(), // OPEN | MITIGATED | RESOLVED
  rootCause: text("root_cause").notNull(),
  openedAt: text("opened_at").notNull(),
  resolvedAt: text("resolved_at"),
});

export const webhooks = sqliteTable("webhooks", {
  id: text("id").primaryKey(),
  label: text("label").notNull(),
  targetUrl: text("target_url").notNull(),
  eventType: text("event_type").notNull(),
  signingSecret: text("signing_secret").notNull(),
  enabled: integer("enabled").notNull().default(1),
  createdAt: text("created_at").notNull(),
});

export const webhookDeliveries = sqliteTable("webhook_deliveries", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  webhookId: text("webhook_id").notNull(),
  eventType: text("event_type").notNull(),
  payload: text("payload").notNull(),
  signature: text("signature").notNull(),
  statusCode: integer("status_code").notNull(),
  mode: text("mode").notNull(), // LIVE | SIMULATED
  createdAt: text("created_at").notNull(),
});

export const auditLogs = sqliteTable("audit_logs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  actor: text("actor").notNull(),
  role: text("role").notNull(),
  action: text("action").notNull(),
  target: text("target").notNull(),
  detail: text("detail").notNull(),
  createdAt: text("created_at").notNull(),
});
