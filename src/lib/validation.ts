import { z } from "zod";

export const ISSUE_STATUSES = ["BACKLOG", "IN_PROGRESS", "IN_REVIEW", "DONE"] as const;
export const ISSUE_PRIORITIES = ["LOW", "MEDIUM", "HIGH", "URGENT"] as const;
export const INCIDENT_SEVERITIES = ["SEV-1", "SEV-2", "SEV-3"] as const;
export const INCIDENT_STATUSES = ["OPEN", "MITIGATED", "RESOLVED"] as const;

export const createIssueSchema = z.object({
  title: z.string().trim().min(3, "Title must be at least 3 characters").max(140),
  description: z.string().trim().min(4).max(1200).default("Engineering work item"),
  status: z.enum(ISSUE_STATUSES).default("BACKLOG"),
  priority: z.enum(ISSUE_PRIORITIES).default("MEDIUM"),
  assignee: z.string().trim().min(2).max(60).default("Aman Singh"),
  sprint: z.string().trim().min(2).max(40).default("Sprint 14"),
  storyPoints: z.coerce.number().int().min(1).max(21).default(3),
});

export const patchIssueSchema = z
  .object({
    title: z.string().trim().min(3, "Title must be at least 3 characters").max(140).optional(),
    description: z.string().trim().min(4, "Description must be at least 4 characters").max(1200).optional(),
    status: z.enum(ISSUE_STATUSES).optional(),
    priority: z.enum(ISSUE_PRIORITIES).optional(),
    assignee: z.string().trim().min(2, "Assignee must be at least 2 characters").max(60).optional(),
    storyPoints: z.coerce.number().int().min(1).max(21).optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, "At least one field must be provided");

export const createIncidentSchema = z.object({
  title: z.string().trim().min(4).max(160),
  service: z.string().trim().min(2).max(80),
  severity: z.enum(INCIDENT_SEVERITIES).default("SEV-2"),
  rootCause: z.string().trim().min(4).max(800),
});

export const patchIncidentSchema = z
  .object({
    status: z.enum(INCIDENT_STATUSES).optional(),
    rootCause: z.string().trim().min(4, "Root cause must be at least 4 characters").max(800).optional(),
  })
  .refine((obj) => obj.status !== undefined || obj.rootCause !== undefined, "Provide status or rootCause");

export const createWebhookSchema = z.object({
  label: z.string().trim().min(2).max(80),
  targetUrl: z
    .string()
    .trim()
    .url("Must be a valid HTTP/HTTPS URL")
    .refine((u) => u.startsWith("http://") || u.startsWith("https://"), "Only HTTP/HTTPS allowed"),
  eventType: z.string().trim().min(3).max(60).default("issue.updated"),
});

export const verifyWebhookSchema = z.object({
  webhookId: z.string().trim().min(1, "Webhook ID is required"),
  payload: z.string().min(1, "Payload is required"),
  signature: z.string().trim().min(1, "Signature is required"),
});

export function computeMttrMinutes(
  items: Array<{ status: string; openedAt: string; resolvedAt: string | null }>
): number | null {
  const durations: number[] = [];
  for (const item of items) {
    if (item.status !== "RESOLVED" || !item.resolvedAt) continue;
    const start = Date.parse(item.openedAt);
    const end = Date.parse(item.resolvedAt);
    if (!Number.isNaN(start) && !Number.isNaN(end) && end >= start) {
      durations.push((end - start) / 60000);
    }
  }
  if (!durations.length) return null;
  const avg = durations.reduce((a, b) => a + b, 0) / durations.length;
  return Math.round(avg * 10) / 10;
}

const ALLOWED_AUDIT_ROLES = new Set(["ADMIN", "ENGINEER", "VIEWER"]);

export function sanitizeSearchLimit(raw: string | null, fallback = 50, max = 200): number {
  const parsed = Number(raw ?? String(fallback));
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(1, Math.trunc(parsed)));
}

export function parseAuditFilters(searchParams: URLSearchParams): {
  role?: string;
  action?: string;
  limit: number;
  error?: string;
} {
  const roleParam = searchParams.get("role")?.trim().toUpperCase() || undefined;
  const actionParam = searchParams.get("action")?.trim().toUpperCase() || undefined;
  const limit = sanitizeSearchLimit(searchParams.get("limit"), 50, 200);

  if (roleParam && !ALLOWED_AUDIT_ROLES.has(roleParam)) {
    return { limit, error: "Invalid role filter. Use ADMIN, ENGINEER, or VIEWER." };
  }
  return { role: roleParam, action: actionParam, limit };
}
