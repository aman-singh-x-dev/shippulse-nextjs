import { describe, expect, it } from "vitest";
import { escapeCsvCell, toCsv } from "@/lib/export";
import {
  canManageAdmin,
  canWriteIssues,
  createSessionToken,
  DEMO_USERS,
  parseSessionToken,
  signHmacSha256,
  toPublicWebhook,
  verifyHmacSha256,
} from "@/lib/security";
import {
  computeMttrMinutes,
  createIssueSchema,
  createWebhookSchema,
  parseAuditFilters,
  patchIncidentSchema,
  patchIssueSchema,
  sanitizeSearchLimit,
  verifyWebhookSchema,
} from "@/lib/validation";

describe("ShipPulse security, validation, and SLO math", () => {
  it("signs and verifies HMAC-SHA256 payloads and rejects tampering", () => {
    const payload = JSON.stringify({ event: "issue.updated", issueId: "ISS-101" });
    const secret = "whsec_unit_test_key";
    const sig = signHmacSha256(payload, secret);

    expect(verifyHmacSha256(payload, sig, secret)).toBe(true);
    expect(verifyHmacSha256(payload + " ", sig, secret)).toBe(false);
    expect(verifyHmacSha256(payload, "0".repeat(sig.length), secret)).toBe(false);
  });

  it("issues and parses HMAC-signed session tokens and enforces RBAC", () => {
    const token = createSessionToken(DEMO_USERS.ADMIN);
    const parsed = parseSessionToken(token);
    expect(parsed?.role).toBe("ADMIN");
    expect(parseSessionToken(token + "tamper")).toBeNull();

    expect(canWriteIssues("ADMIN")).toBe(true);
    expect(canWriteIssues("ENGINEER")).toBe(true);
    expect(canWriteIssues("VIEWER")).toBe(false);
    expect(canManageAdmin("ENGINEER")).toBe(false);
    expect(canManageAdmin("ADMIN")).toBe(true);
  });

  it("validates issue and webhook inputs with Zod", () => {
    expect(createIssueSchema.safeParse({ title: "x" }).success).toBe(false);
    expect(createIssueSchema.safeParse({ title: "Valid API rate limit task", priority: "HIGH" }).success).toBe(true);
    expect(createWebhookSchema.safeParse({ label: "Hook", targetUrl: "ftp://bad.host" }).success).toBe(false);
    expect(createWebhookSchema.safeParse({ label: "Hook", targetUrl: "https://example.com/hook" }).success).toBe(true);
  });

  it("validates full issue edits, incident root-cause updates, and webhook verification inputs", () => {
    expect(patchIssueSchema.safeParse({}).success).toBe(false);
    expect(
      patchIssueSchema.safeParse({
        title: "Harden webhook signature verification",
        description: "Compare HMAC-SHA256 digests with timingSafeEqual.",
        status: "IN_REVIEW",
        priority: "URGENT",
        assignee: "Riya Deshmukh",
        storyPoints: 8,
      }).success
    ).toBe(true);
    expect(patchIssueSchema.safeParse({ storyPoints: 99 }).success).toBe(false);

    expect(patchIncidentSchema.safeParse({}).success).toBe(false);
    expect(patchIncidentSchema.safeParse({ rootCause: "Pool exhaustion resolved via pgbouncer." }).success).toBe(true);
    expect(patchIncidentSchema.safeParse({ status: "MITIGATED" }).success).toBe(true);

    expect(verifyWebhookSchema.safeParse({ webhookId: "", payload: "{}", signature: "abc" }).success).toBe(false);
    expect(
      verifyWebhookSchema.safeParse({ webhookId: "WH-01", payload: '{"ok":true}', signature: "deadbeef" }).success
    ).toBe(true);
  });

  it("computes Mean Time To Resolve (MTTR) accurately from resolved timestamps", () => {
    const mttr = computeMttrMinutes([
      { status: "RESOLVED", openedAt: "2026-12-01T10:00:00Z", resolvedAt: "2026-12-01T10:20:00Z" },
      { status: "RESOLVED", openedAt: "2026-12-01T11:00:00Z", resolvedAt: "2026-12-01T11:40:00Z" },
      { status: "OPEN", openedAt: "2026-12-01T12:00:00Z", resolvedAt: null },
    ]);
    expect(mttr).toBe(30);
  });

  it("handles open-only, empty, and inverted-timestamp incident lists in MTTR math", () => {
    expect(computeMttrMinutes([])).toBeNull();
    expect(
      computeMttrMinutes([{ status: "OPEN", openedAt: "2026-12-01T10:00:00Z", resolvedAt: null }])
    ).toBeNull();
    expect(
      computeMttrMinutes([
        { status: "RESOLVED", openedAt: "2026-12-01T12:00:00Z", resolvedAt: "2026-12-01T11:00:00Z" },
      ])
    ).toBeNull();
  });

  it("redacts full webhook signingSecret from public DTOs", () => {
    const secret = "whsec_super_secret_do_not_leak_12345";
    const dto = toPublicWebhook({
      id: "WH-99",
      label: "Test Sink",
      targetUrl: "https://example.com/hook",
      eventType: "issue.updated",
      signingSecret: secret,
      enabled: 1,
      createdAt: "2026-12-24T00:00:00Z",
    });

    expect("signingSecret" in dto).toBe(false);
    expect(dto.signingSecretMasked).toBe("whsec_super_...");
    expect(JSON.stringify(dto)).not.toContain(secret);
  });

  it("escapes CSV cells safely and prevents spreadsheet formula injection", () => {
    expect(escapeCsvCell("plain text")).toBe("plain text");
    expect(escapeCsvCell('quote "here", comma')).toBe('"quote ""here"", comma"');
    expect(escapeCsvCell("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
    expect(escapeCsvCell(null)).toBe("");

    const csv = toCsv(
      ["id", "title", "storyPoints"],
      [{ id: "ISS-1", title: "Fix, \"auth\"\nbug", storyPoints: 5 }]
    );
    expect(csv).toBe('id,title,storyPoints\r\nISS-1,"Fix, ""auth""\nbug",5\r\n');
  });

  it("parses and bounds audit log filters cleanly", () => {
    expect(parseAuditFilters(new URLSearchParams("role=admin&action=create_issue&limit=999"))).toEqual({
      role: "ADMIN",
      action: "CREATE_ISSUE",
      limit: 200,
    });
    expect(parseAuditFilters(new URLSearchParams("limit=0")).limit).toBe(1);
    expect(parseAuditFilters(new URLSearchParams("role=root")).error).toBeDefined();
  });

  it("clamps query limits safely with sanitizeSearchLimit", () => {
    expect(sanitizeSearchLimit(null, 50, 200)).toBe(50);
    expect(sanitizeSearchLimit("not-a-number", 25, 100)).toBe(25);
    expect(sanitizeSearchLimit("0", 50, 200)).toBe(1);
    expect(sanitizeSearchLimit("999", 50, 200)).toBe(200);
    expect(sanitizeSearchLimit("42.9", 50, 200)).toBe(42);
  });

  it("enforces VIEWER read-only RBAC and masks short webhook secrets safely", () => {
    expect(canManageAdmin("VIEWER")).toBe(false);
    expect(canWriteIssues("VIEWER")).toBe(false);
    const shortDto = toPublicWebhook({
      id: "WH-SHORT",
      label: "Short",
      targetUrl: "https://example.com/h",
      eventType: "issue.created",
      signingSecret: "abc",
      enabled: 0,
      createdAt: "2027-01-01T00:00:00Z",
    });
    expect("signingSecret" in shortDto).toBe(false);
    expect(shortDto.signingSecretMasked).toBe("abc...");
  });
});
