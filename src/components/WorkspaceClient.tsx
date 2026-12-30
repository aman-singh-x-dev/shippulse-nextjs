"use client";

import { Fragment, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Edit3,
  Eye,
  KeyRound,
  Layers,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Webhook,
} from "lucide-react";
import type { UserRole } from "@/lib/security";
import IssueEditModal, { type EditableIssue } from "./IssueEditModal";

export type IssueRow = EditableIssue;

export interface IncidentRow {
  id: string;
  title: string;
  service: string;
  severity: string;
  status: string;
  rootCause: string;
  openedAt: string;
  resolvedAt: string | null;
}

export interface WebhookRow {
  id: string;
  label: string;
  targetUrl: string;
  eventType: string;
  signingSecretMasked: string;
  enabled: number;
  createdAt: string;
}

export interface DeliveryRow {
  id: number;
  webhookId: string;
  eventType: string;
  payload: string;
  signature: string;
  statusCode: number;
  mode: string;
  createdAt: string;
}

export interface AuditRow {
  id: number;
  actor: string;
  role: string;
  action: string;
  target: string;
  detail: string;
  createdAt: string;
}

export interface WorkspacePayload {
  user: { id: string; name: string; email: string; role: UserRole };
  kpis: {
    totalIssues: number;
    donePoints: number;
    totalPoints: number;
    openIncidents: number;
    mttrMinutes: number | null;
    webhooksCount: number;
  };
  issues: IssueRow[];
  incidents: IncidentRow[];
  webhooks: WebhookRow[];
  deliveries: DeliveryRow[];
  auditLogs: AuditRow[];
}

const STATUSES = ["BACKLOG", "IN_PROGRESS", "IN_REVIEW", "DONE"] as const;
const PRIORITIES = ["URGENT", "HIGH", "MEDIUM", "LOW"] as const;

function formatUtcTimestamp(iso: string): string {
  if (!iso) return "—";
  return iso.length >= 19 ? `${iso.slice(0, 10)} ${iso.slice(11, 19)} UTC` : iso;
}

function formatPrettyJson(raw: string): string {
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

export default function WorkspaceClient({ initial }: { initial: WorkspacePayload }) {
  const [data, setData] = useState<WorkspacePayload>(initial);
  const [tab, setTab] = useState<"board" | "incidents" | "webhooks" | "audit">("board");
  const [toast, setToast] = useState<{ msg: string; err?: boolean } | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  // Sprint Board state
  const [newTitle, setNewTitle] = useState("");
  const [newPriority, setNewPriority] = useState("HIGH");
  const [newPoints, setNewPoints] = useState(3);
  const [newAssignee, setNewAssignee] = useState("Aman Singh");
  const [searchQuery, setSearchQuery] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("ALL");
  const [assigneeFilter, setAssigneeFilter] = useState("ALL");
  const [editingIssue, setEditingIssue] = useState<IssueRow | null>(null);

  // Incidents state
  const [incTitle, setIncTitle] = useState("");
  const [incService, setIncService] = useState("");
  const [incSeverity, setIncSeverity] = useState("SEV-2");
  const [incCause, setIncCause] = useState("");
  const [incidentFilter, setIncidentFilter] = useState<"ALL" | "OPEN" | "MITIGATED" | "RESOLVED">("ALL");
  const [editingIncidentId, setEditingIncidentId] = useState<string | null>(null);
  const [incidentNotesDraft, setIncidentNotesDraft] = useState("");
  const [incidentStatusDraft, setIncidentStatusDraft] = useState("OPEN");

  // Webhooks state
  const [whLabel, setWhLabel] = useState("");
  const [whUrl, setWhUrl] = useState("https://httpbin.org/post");
  const [expandedDeliveryId, setExpandedDeliveryId] = useState<number | null>(
    initial.deliveries[0]?.id ?? null
  );
  const [verifyWebhookId, setVerifyWebhookId] = useState(
    initial.deliveries[0]?.webhookId ?? initial.webhooks[0]?.id ?? ""
  );
  const [verifyPayload, setVerifyPayload] = useState(initial.deliveries[0]?.payload ?? "");
  const [verifySignature, setVerifySignature] = useState(initial.deliveries[0]?.signature ?? "");
  const [verifyResult, setVerifyResult] = useState<{
    valid: boolean;
    webhookId: string;
    label?: string;
    algorithm: string;
    checkedAt: string;
  } | null>(null);

  const canWrite = data.user.role === "ADMIN" || data.user.role === "ENGINEER";
  const isAdmin = data.user.role === "ADMIN";
  const viewerTooltip = "Read-only in VIEWER role — switch to ENGINEER or ADMIN to edit";
  const adminTooltip = "Requires ADMIN role (enforced server-side with HTTP 403)";

  function flash(msg: string, err = false) {
    setToast({ msg, err });
    setTimeout(() => setToast(null), 3500);
  }

  async function reload() {
    const res = await fetch("/api/workspace", { cache: "no-store" });
    if (res.ok) {
      const next: WorkspacePayload = await res.json();
      setData(next);
      if (!verifyWebhookId && next.webhooks[0]?.id) {
        setVerifyWebhookId(next.webhooks[0].id);
      }
    }
  }

  async function switchRole(role: UserRole) {
    setBusyAction("role");
    try {
      const res = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
      });
      if (!res.ok) return flash("Role switch failed", true);
      await reload();
      flash(`Signed in as ${role} (HMAC session cookie updated).`);
    } finally {
      setBusyAction(null);
    }
  }

  async function createIssue(e: React.FormEvent) {
    e.preventDefault();
    if (!canWrite) return flash(viewerTooltip, true);
    setBusyAction("create-issue");
    try {
      const res = await fetch("/api/issues", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newTitle,
          priority: newPriority,
          storyPoints: newPoints,
          assignee: newAssignee,
        }),
      });
      const body = await res.json();
      if (!res.ok) return flash(body.error || "Failed to create issue", true);
      setNewTitle("");
      await reload();
      flash(`Created ${body.issue.id}`);
    } finally {
      setBusyAction(null);
    }
  }

  async function moveIssue(id: string, status: string) {
    if (!canWrite) return flash(viewerTooltip, true);
    setBusyAction(`move-${id}`);
    try {
      const res = await fetch(`/api/issues/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const body = await res.json();
      if (!res.ok) return flash(body.error || "Update blocked", true);
      await reload();
      flash(`Moved ${id} to ${status.replace("_", " ")}`);
    } finally {
      setBusyAction(null);
    }
  }

  async function deleteIssue(id: string) {
    if (!isAdmin) return flash(adminTooltip, true);
    setBusyAction(`del-${id}`);
    try {
      const res = await fetch(`/api/issues/${encodeURIComponent(id)}`, { method: "DELETE" });
      const body = await res.json();
      if (!res.ok) return flash(body.error || "Delete failed", true);
      await reload();
      flash(`Deleted ${id}`);
    } finally {
      setBusyAction(null);
    }
  }

  async function declareIncident(e: React.FormEvent) {
    e.preventDefault();
    if (!canWrite) return flash(viewerTooltip, true);
    setBusyAction("create-incident");
    try {
      const res = await fetch("/api/incidents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: incTitle,
          service: incService,
          severity: incSeverity,
          rootCause: incCause,
        }),
      });
      const body = await res.json();
      if (!res.ok) return flash(body.error || "Failed", true);
      setIncTitle("");
      setIncService("");
      setIncCause("");
      await reload();
      flash(`Declared ${body.incident.id}`);
    } finally {
      setBusyAction(null);
    }
  }

  async function resolveIncident(id: string) {
    if (!canWrite) return flash(viewerTooltip, true);
    setBusyAction(`resolve-${id}`);
    try {
      const res = await fetch(`/api/incidents/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "RESOLVED" }),
      });
      const body = await res.json();
      if (!res.ok) return flash(body.error || "Update failed", true);
      await reload();
      flash(`Resolved ${id} — MTTR updated.`);
    } finally {
      setBusyAction(null);
    }
  }

  function startEditingIncident(inc: IncidentRow) {
    setEditingIncidentId(inc.id);
    setIncidentNotesDraft(inc.rootCause);
    setIncidentStatusDraft(inc.status);
  }

  async function saveIncidentNotes(id: string) {
    if (!canWrite) return flash(viewerTooltip, true);
    setBusyAction(`save-inc-${id}`);
    try {
      const res = await fetch(`/api/incidents/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: incidentStatusDraft,
          rootCause: incidentNotesDraft,
        }),
      });
      const body = await res.json();
      if (!res.ok) return flash(body.error || "Failed to update incident notes", true);
      setEditingIncidentId(null);
      await reload();
      flash(`Updated ${id} incident notes & status.`);
    } finally {
      setBusyAction(null);
    }
  }

  async function registerWebhook(e: React.FormEvent) {
    e.preventDefault();
    if (!isAdmin) return flash(adminTooltip, true);
    setBusyAction("create-webhook");
    try {
      const res = await fetch("/api/webhooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label: whLabel, targetUrl: whUrl }),
      });
      const body = await res.json();
      if (!res.ok) return flash(body.error || "Webhook creation failed", true);
      setWhLabel("");
      await reload();
      flash(`Registered ${body.webhook.id}`);
    } finally {
      setBusyAction(null);
    }
  }

  async function dispatchWebhook(webhookId: string) {
    if (!canWrite) return flash(viewerTooltip, true);
    setBusyAction(`dispatch-${webhookId}`);
    try {
      const res = await fetch("/api/webhooks/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ webhookId }),
      });
      const body = await res.json();
      if (!res.ok) return flash(body.error || "Dispatch failed", true);
      await reload();
      flash(`Dispatched HMAC-SHA256 signed payload (${body.signature.slice(0, 12)}...).`);
    } finally {
      setBusyAction(null);
    }
  }

  function loadDeliveryIntoVerifier(delivery: DeliveryRow) {
    setVerifyWebhookId(delivery.webhookId);
    setVerifyPayload(delivery.payload);
    setVerifySignature(delivery.signature);
    setVerifyResult(null);
  }

  async function verifySignatureSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusyAction("verify-webhook");
    try {
      const res = await fetch("/api/webhooks/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          webhookId: verifyWebhookId,
          payload: verifyPayload,
          signature: verifySignature,
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        setVerifyResult(null);
        return flash(body.error || "Verification request failed", true);
      }
      setVerifyResult(body);
    } finally {
      setBusyAction(null);
    }
  }

  async function resetDemo() {
    if (!isAdmin) return flash(adminTooltip, true);
    setBusyAction("reset");
    try {
      const res = await fetch("/api/reset", { method: "POST" });
      const body = await res.json();
      if (!res.ok) return flash(body.error || "Only ADMIN can reset", true);
      setEditingIssue(null);
      setEditingIncidentId(null);
      setVerifyResult(null);
      await reload();
      flash("Reset Sprint 14 workspace data.");
    } finally {
      setBusyAction(null);
    }
  }

  const assignees = useMemo(() => {
    const set = new Set<string>(["Aman Singh", "Riya Deshmukh"]);
    for (const issue of data.issues) {
      if (issue.assignee) set.add(issue.assignee);
    }
    return Array.from(set).sort();
  }, [data.issues]);

  const filteredIssues = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return data.issues.filter((issue) => {
      if (priorityFilter !== "ALL" && issue.priority !== priorityFilter) return false;
      if (assigneeFilter !== "ALL" && issue.assignee !== assigneeFilter) return false;
      if (q) {
        const hay = `${issue.id} ${issue.title} ${issue.description} ${issue.assignee}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data.issues, searchQuery, priorityFilter, assigneeFilter]);

  const hasActiveIssueFilters =
    searchQuery.trim().length > 0 || priorityFilter !== "ALL" || assigneeFilter !== "ALL";

  const incidentSummary = useMemo(() => {
    let sev1 = 0;
    let sev2 = 0;
    let sev3 = 0;
    let open = 0;
    let mitigated = 0;
    let resolved = 0;
    for (const inc of data.incidents) {
      if (inc.severity === "SEV-1") sev1 += 1;
      else if (inc.severity === "SEV-2") sev2 += 1;
      else if (inc.severity === "SEV-3") sev3 += 1;

      if (inc.status === "RESOLVED") resolved += 1;
      else if (inc.status === "MITIGATED") mitigated += 1;
      else open += 1;
    }
    return { sev1, sev2, sev3, open, mitigated, resolved, total: data.incidents.length };
  }, [data.incidents]);

  const filteredIncidents = useMemo(() => {
    if (incidentFilter === "ALL") return data.incidents;
    return data.incidents.filter((inc) => inc.status === incidentFilter);
  }, [data.incidents, incidentFilter]);

  const priorityPill = (p: string) =>
    p === "URGENT" ? "pill red" : p === "HIGH" ? "pill amber" : p === "MEDIUM" ? "pill indigo" : "pill gray";

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <header
        className="sp-header"
        style={{
          background: "#18181b",
          color: "#fafafa",
          borderBottom: "1px solid #27272a",
          padding: "13px 24px",
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 12,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ width: 32, height: 32, borderRadius: 8, background: "#4338ca", display: "grid", placeItems: "center", flexShrink: 0 }}>
            <Layers size={17} color="#fff" />
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: 15 }}>ShipPulse Workspace</div>
            <div style={{ fontSize: 11.5, color: "#a1a1aa" }}>
              Next.js App Router • Strict TypeScript • Drizzle SQLite • RBAC
            </div>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span
            className={canWrite ? "pill indigo" : "pill amber"}
            style={
              canWrite
                ? { background: "#312e81", color: "#e0e7ff", borderColor: "#4f46e5" }
                : { background: "#451a03", color: "#fde68a", borderColor: "#b45309" }
            }
          >
            {canWrite ? <KeyRound size={12} /> : <Lock size={12} />}
            Role: {data.user.role}
          </span>
          <select
            aria-label="Switch active demo role"
            value={data.user.role}
            disabled={busyAction === "role"}
            onChange={(e) => switchRole(e.target.value as UserRole)}
            style={{
              background: "#27272a",
              color: "#fafafa",
              border: "1px solid #3f3f46",
              borderRadius: 7,
              padding: "5px 9px",
              fontSize: 12.5,
            }}
          >
            <option value="ADMIN">Switch Role: ADMIN</option>
            <option value="ENGINEER">Switch Role: ENGINEER</option>
            <option value="VIEWER">Switch Role: VIEWER (Read-Only)</option>
          </select>
          <a
            className="btn sm"
            href="/api/export/csv?type=issues"
            download="shippulse-issues.csv"
            style={{ background: "#27272a", color: "#fafafa", borderColor: "#3f3f46", textDecoration: "none" }}
            title="Download sprint issues as CSV"
          >
            Issues CSV
          </a>
          <a
            className="btn sm"
            href="/api/export/csv?type=incidents"
            download="shippulse-incidents.csv"
            style={{ background: "#27272a", color: "#fafafa", borderColor: "#3f3f46", textDecoration: "none" }}
            title="Download incident ledger as CSV"
          >
            Incidents CSV
          </a>
          <a
            className="btn sm"
            href="/api/export/csv?type=audit"
            download="shippulse-audit.csv"
            style={{ background: "#27272a", color: "#fafafa", borderColor: "#3f3f46", textDecoration: "none" }}
            title="Download audit log as CSV"
          >
            Audit CSV
          </a>
          <a
            className="btn sm"
            href="/api/export/json"
            download="shippulse-backup.json"
            style={{ background: "#27272a", color: "#fafafa", borderColor: "#3f3f46", textDecoration: "none" }}
            title="Download full workspace JSON snapshot"
          >
            JSON Backup
          </a>
          <button
            className="btn sm"
            style={{ background: "#27272a", color: "#fafafa", borderColor: "#3f3f46" }}
            onClick={resetDemo}
            disabled={!isAdmin || busyAction === "reset"}
            title={!isAdmin ? adminTooltip : "Reset workspace to initial Sprint 14 seed"}
          >
            <RefreshCw size={12} /> {busyAction === "reset" ? "Resetting..." : "Reset Sprint"}
          </button>
        </div>
      </header>

      <div className="sp-container" style={{ maxWidth: 1360, width: "100%", margin: "0 auto", padding: "20px 22px 48px" }}>
        {!canWrite && (
          <div className="rbac-banner" role="status">
            <Lock size={16} style={{ flexShrink: 0 }} />
            <div>
              <strong>Read-Only VIEWER Mode Active:</strong> Mutation controls (create, edit, status move, incident updates, and webhook dispatch) are disabled in the UI and enforced server-side with HTTP 403. Switch to <strong>ENGINEER</strong> or <strong>ADMIN</strong> to mutate state.
            </div>
          </div>
        )}

        <div className="sp-grid-4" style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 14, marginBottom: 18 }}>
          <div className="card">
            <div className="small" style={{ fontWeight: 600, textTransform: "uppercase" }}>Sprint Velocity</div>
            <div style={{ fontSize: 24, fontWeight: 700, marginTop: 4 }}>{data.kpis.donePoints} / {data.kpis.totalPoints} pts</div>
            <div className="small">{data.kpis.totalIssues} active issues in Sprint 14</div>
          </div>
          <div className="card">
            <div className="small" style={{ fontWeight: 600, textTransform: "uppercase" }}>Open Incidents</div>
            <div style={{ fontSize: 24, fontWeight: 700, marginTop: 4, color: data.kpis.openIncidents ? "#b91c1c" : "#047857" }}>{data.kpis.openIncidents}</div>
            <div className="small">Active service disruptions</div>
          </div>
          <div className="card">
            <div className="small" style={{ fontWeight: 600, textTransform: "uppercase" }}>Mean Time To Resolve</div>
            <div style={{ fontSize: 24, fontWeight: 700, marginTop: 4 }}>{data.kpis.mttrMinutes !== null ? `${data.kpis.mttrMinutes} min` : "—"}</div>
            <div className="small">Calculated from resolved timestamps</div>
          </div>
          <div className="card">
            <div className="small" style={{ fontWeight: 600, textTransform: "uppercase" }}>Signed Webhooks</div>
            <div style={{ fontSize: 24, fontWeight: 700, marginTop: 4 }}>{data.kpis.webhooksCount}</div>
            <div className="small">HMAC-SHA256 verified deliveries</div>
          </div>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
          <button className={`btn ${tab === "board" ? "primary" : ""}`} onClick={() => setTab("board")}>
            <CheckCircle2 size={14} /> Sprint Board
          </button>
          <button className={`btn ${tab === "incidents" ? "primary" : ""}`} onClick={() => setTab("incidents")}>
            <AlertTriangle size={14} /> Incidents &amp; MTTR
          </button>
          <button className={`btn ${tab === "webhooks" ? "primary" : ""}`} onClick={() => setTab("webhooks")}>
            <Webhook size={14} /> Signed Webhooks
          </button>
          <button className={`btn ${tab === "audit" ? "primary" : ""}`} onClick={() => setTab("audit")}>
            <Shield size={14} /> RBAC Audit Log
          </button>
        </div>

        {tab === "board" && (
          <div>
            <form
              onSubmit={createIssue}
              className="card"
              style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", marginBottom: 12 }}
            >
              <input
                className="input"
                style={{ flex: "1 1 220px" }}
                placeholder={canWrite ? "New engineering task title..." : "Read-only VIEWER role — switch role to create issues"}
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                disabled={!canWrite || busyAction === "create-issue"}
                title={!canWrite ? viewerTooltip : undefined}
                required
              />
              <select
                className="select"
                aria-label="New issue priority"
                style={{ flex: "0 1 130px", minWidth: 110 }}
                value={newPriority}
                onChange={(e) => setNewPriority(e.target.value)}
                disabled={!canWrite || busyAction === "create-issue"}
                title={!canWrite ? viewerTooltip : undefined}
              >
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
              <select
                className="select"
                aria-label="New issue assignee"
                style={{ flex: "0 1 160px", minWidth: 130 }}
                value={newAssignee}
                onChange={(e) => setNewAssignee(e.target.value)}
                disabled={!canWrite || busyAction === "create-issue"}
                title={!canWrite ? viewerTooltip : undefined}
              >
                {assignees.map((a) => (
                  <option key={a} value={a}>{a}</option>
                ))}
              </select>
              <select
                className="select"
                aria-label="New issue story points"
                style={{ flex: "0 1 105px", minWidth: 92 }}
                value={newPoints}
                onChange={(e) => setNewPoints(Number(e.target.value))}
                disabled={!canWrite || busyAction === "create-issue"}
                title={!canWrite ? viewerTooltip : undefined}
              >
                {[1, 2, 3, 5, 8, 13].map((pt) => (
                  <option key={pt} value={pt}>{pt} pts</option>
                ))}
              </select>
              <button
                className="btn primary"
                type="submit"
                disabled={!canWrite || busyAction === "create-issue"}
                title={!canWrite ? viewerTooltip : "Create new Sprint 14 issue"}
              >
                <Plus size={14} /> {busyAction === "create-issue" ? "Creating..." : "Create Issue"}
              </button>
            </form>

            <div
              className="card"
              style={{
                display: "flex",
                gap: 10,
                flexWrap: "wrap",
                alignItems: "center",
                marginBottom: 16,
                padding: "11px 14px",
              }}
            >
              <div style={{ position: "relative", flex: "1 1 220px", minWidth: 180 }}>
                <Search
                  size={14}
                  style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "var(--muted)", pointerEvents: "none" }}
                />
                <input
                  className="input"
                  aria-label="Search sprint issues"
                  style={{ paddingLeft: 30 }}
                  placeholder="Search ID, title, or description..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>

              <select
                className="select"
                aria-label="Filter by priority"
                style={{ flex: "0 1 155px", minWidth: 130 }}
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
              >
                <option value="ALL">All Priorities</option>
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>

              <select
                className="select"
                aria-label="Filter by assignee"
                style={{ flex: "0 1 175px", minWidth: 140 }}
                value={assigneeFilter}
                onChange={(e) => setAssigneeFilter(e.target.value)}
              >
                <option value="ALL">All Assignees</option>
                {assignees.map((a) => (
                  <option key={a} value={a}>{a}</option>
                ))}
              </select>

              <div style={{ display: "flex", alignItems: "center", gap: 8, marginLeft: "auto" }}>
                <span className="small">
                  Showing {filteredIssues.length} of {data.issues.length}
                </span>
                {hasActiveIssueFilters && (
                  <button
                    type="button"
                    className="btn sm"
                    onClick={() => {
                      setSearchQuery("");
                      setPriorityFilter("ALL");
                      setAssigneeFilter("ALL");
                    }}
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            <div className="sp-board" style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 14 }}>
              {STATUSES.map((col) => {
                const colItems = filteredIssues.filter((i) => i.status === col);
                return (
                  <div key={col} className="card" style={{ background: "#f4f4f5" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                      <span className="mono" style={{ fontWeight: 700 }}>{col.replace("_", " ")}</span>
                      <span className="pill gray">{colItems.length}</span>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                      {colItems.length === 0 ? (
                        <div className="small" style={{ padding: "14px 10px", textAlign: "center", border: "1px dashed var(--line-2)", borderRadius: 8 }}>
                          {hasActiveIssueFilters ? "No matching issues" : "No issues"}
                        </div>
                      ) : (
                        colItems.map((item) => (
                          <div key={item.id} className="issue-card">
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                              <span className="mono small">{item.id}</span>
                              <span className={priorityPill(item.priority)}>{item.priority}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setEditingIssue(item)}
                              style={{
                                background: "none",
                                border: "none",
                                padding: 0,
                                textAlign: "left",
                                fontWeight: 600,
                                fontSize: 13.5,
                                marginBottom: 4,
                                cursor: "pointer",
                                color: "var(--ink)",
                                width: "100%",
                              }}
                              title="Open issue details & edit"
                            >
                              {item.title}
                            </button>
                            <div className="issue-desc-clamp">{item.description}</div>
                            <div className="small" style={{ marginBottom: 8 }}>{item.assignee} • {item.storyPoints} pts</div>
                            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                              <select
                                className="select"
                                aria-label={`Status for ${item.id}`}
                                style={{ padding: "4px 6px", fontSize: 12, flex: 1, minWidth: 105 }}
                                value={item.status}
                                disabled={!canWrite || busyAction === `move-${item.id}`}
                                title={!canWrite ? viewerTooltip : "Move issue column"}
                                onChange={(e) => moveIssue(item.id, e.target.value)}
                              >
                                {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                              </select>
                              <button
                                type="button"
                                className="btn sm"
                                onClick={() => setEditingIssue(item)}
                                title={canWrite ? "Edit issue details" : "Inspect issue details (read-only)"}
                              >
                                {canWrite ? <Edit3 size={12} /> : <Eye size={12} />}
                                {canWrite ? "Edit" : "View"}
                              </button>
                              {isAdmin && (
                                <button
                                  type="button"
                                  className="btn sm danger"
                                  disabled={busyAction === `del-${item.id}`}
                                  onClick={() => deleteIssue(item.id)}
                                >
                                  Del
                                </button>
                              )}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === "incidents" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div className="card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, padding: "12px 16px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <span className="small" style={{ fontWeight: 700, textTransform: "uppercase", marginRight: 4 }}>Severity Breakdown:</span>
                <span className="pill red">SEV-1: {incidentSummary.sev1}</span>
                <span className="pill amber">SEV-2: {incidentSummary.sev2}</span>
                <span className="pill gray">SEV-3: {incidentSummary.sev3}</span>
                <span className="pill indigo">Open: {incidentSummary.open}</span>
                <span className="pill green">Resolved: {incidentSummary.resolved}</span>
              </div>

              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }} role="group" aria-label="Filter incidents by status">
                {(["ALL", "OPEN", "MITIGATED", "RESOLVED"] as const).map((statusKey) => {
                  const count =
                    statusKey === "ALL"
                      ? incidentSummary.total
                      : statusKey === "OPEN"
                        ? incidentSummary.open
                        : statusKey === "MITIGATED"
                          ? incidentSummary.mitigated
                          : incidentSummary.resolved;
                  return (
                    <button
                      key={statusKey}
                      type="button"
                      className={`btn sm ${incidentFilter === statusKey ? "primary" : ""}`}
                      onClick={() => setIncidentFilter(statusKey)}
                    >
                      {statusKey} ({count})
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="sp-grid-2" style={{ display: "grid", gridTemplateColumns: "1.35fr 0.65fr", gap: 16 }}>
              <div className="card">
                <h2 style={{ margin: "0 0 12px", fontSize: 15 }}>Incident &amp; SLO Ledger</h2>
                <div className="table-wrap">
                  <table className="tbl">
                    <thead>
                      <tr>
                        <th>ID</th>
                        <th>Incident &amp; Root Cause</th>
                        <th>Service</th>
                        <th>Severity</th>
                        <th>Status</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredIncidents.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="small" style={{ textAlign: "center", padding: "18px 10px" }}>
                            No incidents match status {incidentFilter}.
                          </td>
                        </tr>
                      ) : (
                        filteredIncidents.map((inc) => {
                          const isEditingNotes = editingIncidentId === inc.id;
                          return (
                            <tr key={inc.id}>
                              <td className="mono" style={{ whiteSpace: "nowrap" }}>{inc.id}</td>
                              <td style={{ minWidth: 230 }}>
                                <div style={{ fontWeight: 600 }}>{inc.title}</div>
                                {isEditingNotes ? (
                                  <div style={{ marginTop: 8, display: "flex", flexDirection: "column", gap: 8 }}>
                                    <textarea
                                      className="textarea"
                                      rows={3}
                                      aria-label={`Root cause notes for ${inc.id}`}
                                      value={incidentNotesDraft}
                                      onChange={(e) => setIncidentNotesDraft(e.target.value)}
                                    />
                                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                                      <select
                                        className="select"
                                        aria-label={`Status for ${inc.id}`}
                                        style={{ maxWidth: 140, padding: "4px 8px", fontSize: 12 }}
                                        value={incidentStatusDraft}
                                        onChange={(e) => setIncidentStatusDraft(e.target.value)}
                                      >
                                        <option value="OPEN">OPEN</option>
                                        <option value="MITIGATED">MITIGATED</option>
                                        <option value="RESOLVED">RESOLVED</option>
                                      </select>
                                      <button
                                        type="button"
                                        className="btn sm primary"
                                        disabled={busyAction === `save-inc-${inc.id}`}
                                        onClick={() => saveIncidentNotes(inc.id)}
                                      >
                                        {busyAction === `save-inc-${inc.id}` ? "Saving..." : "Save Notes"}
                                      </button>
                                      <button
                                        type="button"
                                        className="btn sm"
                                        onClick={() => setEditingIncidentId(null)}
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <div className="small" style={{ marginTop: 3 }}>{inc.rootCause}</div>
                                )}
                              </td>
                              <td className="mono">{inc.service}</td>
                              <td>
                                <span className={inc.severity === "SEV-1" ? "pill red" : inc.severity === "SEV-2" ? "pill amber" : "pill gray"}>
                                  {inc.severity}
                                </span>
                              </td>
                              <td>
                                <span className={inc.status === "RESOLVED" ? "pill green" : inc.status === "MITIGATED" ? "pill amber" : "pill red"}>
                                  {inc.status}
                                </span>
                              </td>
                              <td>
                                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                                  <button
                                    type="button"
                                    className="btn sm"
                                    disabled={!canWrite}
                                    title={!canWrite ? viewerTooltip : "Update root-cause notes or status"}
                                    onClick={() => startEditingIncident(inc)}
                                  >
                                    Edit Notes
                                  </button>
                                  {inc.status !== "RESOLVED" && (
                                    <button
                                      type="button"
                                      className="btn sm primary"
                                      disabled={!canWrite || busyAction === `resolve-${inc.id}`}
                                      title={!canWrite ? viewerTooltip : "Mark incident resolved"}
                                      onClick={() => resolveIncident(inc.id)}
                                    >
                                      {busyAction === `resolve-${inc.id}` ? "..." : "Resolve"}
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <form onSubmit={declareIncident} className="card" style={{ height: "fit-content", display: "flex", flexDirection: "column", gap: 10 }}>
                <h3 style={{ margin: 0, fontSize: 15 }}>
                  <Activity size={15} style={{ verticalAlign: "middle", marginRight: 5 }} />Declare Incident
                </h3>
                <input
                  className="input"
                  placeholder="Incident title..."
                  value={incTitle}
                  onChange={(e) => setIncTitle(e.target.value)}
                  disabled={!canWrite || busyAction === "create-incident"}
                  title={!canWrite ? viewerTooltip : undefined}
                  required
                />
                <input
                  className="input mono"
                  placeholder="Affected service (e.g. rag-api)"
                  value={incService}
                  onChange={(e) => setIncService(e.target.value)}
                  disabled={!canWrite || busyAction === "create-incident"}
                  title={!canWrite ? viewerTooltip : undefined}
                  required
                />
                <select
                  className="select"
                  value={incSeverity}
                  onChange={(e) => setIncSeverity(e.target.value)}
                  disabled={!canWrite || busyAction === "create-incident"}
                  title={!canWrite ? viewerTooltip : undefined}
                >
                  <option value="SEV-1">SEV-1 (Critical)</option>
                  <option value="SEV-2">SEV-2 (Degraded)</option>
                  <option value="SEV-3">SEV-3 (Minor)</option>
                </select>
                <textarea
                  className="textarea"
                  rows={3}
                  placeholder="Initial root cause / mitigation notes..."
                  value={incCause}
                  onChange={(e) => setIncCause(e.target.value)}
                  disabled={!canWrite || busyAction === "create-incident"}
                  title={!canWrite ? viewerTooltip : undefined}
                  required
                />
                <button
                  className="btn danger"
                  type="submit"
                  disabled={!canWrite || busyAction === "create-incident"}
                  title={!canWrite ? viewerTooltip : "Open new incident"}
                >
                  {busyAction === "create-incident" ? "Opening..." : "Open Incident"}
                </button>
              </form>
            </div>
          </div>
        )}

        {tab === "webhooks" && (
          <div className="sp-grid-2" style={{ display: "grid", gridTemplateColumns: "1.25fr 0.75fr", gap: 16 }}>
            <div className="card">
              <h2 style={{ margin: "0 0 10px", fontSize: 15 }}>Registered Sinks &amp; Signed Deliveries</h2>
              {data.webhooks.map((w) => (
                <div
                  key={w.id}
                  style={{
                    padding: "10px 0",
                    borderBottom: "1px solid var(--line)",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 10,
                    flexWrap: "wrap",
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600 }}>
                      {w.label} <span className="mono small">({w.id})</span>
                    </div>
                    <div className="mono small" style={{ wordBreak: "break-all" }}>
                      {w.targetUrl} • Secret {w.signingSecretMasked}
                    </div>
                  </div>
                  <button
                    className="btn sm primary"
                    disabled={!canWrite || busyAction === `dispatch-${w.id}`}
                    title={!canWrite ? viewerTooltip : "Sign and dispatch sample webhook event"}
                    onClick={() => dispatchWebhook(w.id)}
                  >
                    {busyAction === `dispatch-${w.id}` ? "Dispatching..." : "Dispatch Signed Test"}
                  </button>
                </div>
              ))}

              <h3 style={{ margin: "16px 0 8px", fontSize: 13.5 }}>Recent HMAC-SHA256 Dispatches</h3>
              <div className="table-wrap">
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>Webhook</th>
                      <th>Event</th>
                      <th>X-ShipPulse-Signature</th>
                      <th>Status</th>
                      <th>Inspect</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.deliveries.map((d) => {
                      const isExpanded = expandedDeliveryId === d.id;
                      return (
                        <Fragment key={d.id}>
                          <tr>
                            <td className="mono">{d.webhookId}</td>
                            <td className="mono">{d.eventType}</td>
                            <td className="mono">{d.signature.slice(0, 18)}...</td>
                            <td>
                              <span className="pill green">
                                {d.statusCode} {d.mode}
                              </span>
                            </td>
                            <td>
                              <div style={{ display: "flex", gap: 6 }}>
                                <button
                                  type="button"
                                  className="btn sm"
                                  onClick={() => setExpandedDeliveryId(isExpanded ? null : d.id)}
                                >
                                  {isExpanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                                  JSON
                                </button>
                                <button
                                  type="button"
                                  className="btn sm"
                                  onClick={() => loadDeliveryIntoVerifier(d)}
                                  title="Load payload & signature into the live HMAC verifier"
                                >
                                  Verify
                                </button>
                              </div>
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr key={`${d.id}-preview`}>
                              <td colSpan={5} style={{ background: "#fafafa", padding: "10px 12px" }}>
                                <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 6, marginBottom: 6 }}>
                                  <span className="small" style={{ wordBreak: "break-all" }}>
                                    Full Signature: <span className="mono">{d.signature}</span>
                                  </span>
                                  <span className="small">{formatUtcTimestamp(d.createdAt)}</span>
                                </div>
                                <pre className="code-block">{formatPrettyJson(d.payload)}</pre>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <form onSubmit={verifySignatureSubmit} className="card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <h3 style={{ margin: 0, fontSize: 15 }}>
                    <ShieldCheck size={15} style={{ verticalAlign: "middle", marginRight: 5 }} />Verify HMAC-SHA256 Signature
                  </h3>
                  <span className="pill indigo">Server-Side Check</span>
                </div>
                <div className="small">
                  Test live signature validation via <span className="mono">POST /api/webhooks/verify</span> without exposing the signing secret.
                </div>

                <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  <span className="small" style={{ fontWeight: 600, color: "var(--soft)" }}>Webhook Sink</span>
                  <select
                    className="select mono"
                    value={verifyWebhookId}
                    onChange={(e) => {
                      setVerifyWebhookId(e.target.value);
                      setVerifyResult(null);
                    }}
                    required
                  >
                    {data.webhooks.map((w) => (
                      <option key={w.id} value={w.id}>{w.id} — {w.label}</option>
                    ))}
                  </select>
                </label>

                <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  <span className="small" style={{ fontWeight: 600, color: "var(--soft)" }}>Raw Payload (Exact JSON String)</span>
                  <textarea
                    className="textarea mono"
                    rows={4}
                    placeholder='{"event":"issue.updated","issueId":"ISS-101"}'
                    value={verifyPayload}
                    onChange={(e) => {
                      setVerifyPayload(e.target.value);
                      setVerifyResult(null);
                    }}
                    required
                  />
                </label>

                <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  <span className="small" style={{ fontWeight: 600, color: "var(--soft)" }}>X-ShipPulse-Signature (Hex)</span>
                  <input
                    className="input mono"
                    placeholder="64-char hex HMAC-SHA256 digest..."
                    value={verifySignature}
                    onChange={(e) => {
                      setVerifySignature(e.target.value);
                      setVerifyResult(null);
                    }}
                    required
                  />
                </label>

                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button className="btn primary" type="submit" disabled={busyAction === "verify-webhook" || !data.webhooks.length}>
                    {busyAction === "verify-webhook" ? "Verifying..." : "Verify Signature"}
                  </button>
                  {data.deliveries[0] && (
                    <button
                      type="button"
                      className="btn sm"
                      onClick={() => loadDeliveryIntoVerifier(data.deliveries[0])}
                    >
                      Use Latest Delivery
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn sm"
                    disabled={!verifyPayload}
                    onClick={() => {
                      setVerifyPayload((p) => `${p} `);
                      setVerifyResult(null);
                    }}
                    title="Append a space to test tamper detection"
                  >
                    Tamper +1 Space
                  </button>
                </div>

                {verifyResult && (
                  <div
                    role="status"
                    style={{
                      padding: "10px 12px",
                      borderRadius: 8,
                      border: `1px solid ${verifyResult.valid ? "#a7f3d0" : "#fecaca"}`,
                      background: verifyResult.valid ? "var(--green-soft)" : "var(--red-soft)",
                      color: verifyResult.valid ? "var(--green)" : "var(--red)",
                      display: "flex",
                      alignItems: "flex-start",
                      gap: 8,
                      fontSize: 13,
                    }}
                  >
                    {verifyResult.valid ? <ShieldCheck size={16} style={{ flexShrink: 0, marginTop: 2 }} /> : <ShieldAlert size={16} style={{ flexShrink: 0, marginTop: 2 }} />}
                    <div>
                      <div style={{ fontWeight: 700 }}>
                        {verifyResult.valid ? "VALID — HMAC-SHA256 Signature Matched" : "INVALID — Signature Mismatch"}
                      </div>
                      <div style={{ fontSize: 12, opacity: 0.9 }}>
                        {verifyResult.webhookId} • {verifyResult.algorithm} • {formatUtcTimestamp(verifyResult.checkedAt)}
                      </div>
                    </div>
                  </div>
                )}
              </form>

              <form onSubmit={registerWebhook} className="card" style={{ height: "fit-content", display: "flex", flexDirection: "column", gap: 10 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <h3 style={{ margin: 0, fontSize: 15 }}>Register Outbound Webhook</h3>
                  <span className="pill gray">ADMIN only</span>
                </div>
                <input
                  className="input"
                  placeholder="Sink label (e.g. PagerDuty)"
                  value={whLabel}
                  onChange={(e) => setWhLabel(e.target.value)}
                  disabled={!isAdmin || busyAction === "create-webhook"}
                  title={!isAdmin ? adminTooltip : undefined}
                  required
                />
                <input
                  className="input mono"
                  placeholder="https://..."
                  value={whUrl}
                  onChange={(e) => setWhUrl(e.target.value)}
                  disabled={!isAdmin || busyAction === "create-webhook"}
                  title={!isAdmin ? adminTooltip : undefined}
                  required
                />
                <button
                  className="btn primary"
                  type="submit"
                  disabled={!isAdmin || busyAction === "create-webhook"}
                  title={!isAdmin ? adminTooltip : "Register a new HMAC-signed webhook sink"}
                >
                  {busyAction === "create-webhook" ? "Registering..." : "Create Signed Endpoint"}
                </button>
              </form>
            </div>
          </div>
        )}

        {tab === "audit" && (
          <div className="card">
            <h2 style={{ margin: "0 0 12px", fontSize: 15 }}>RBAC Mutation Audit Log</h2>
            <div className="table-wrap">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>Actor</th>
                    <th>Role</th>
                    <th>Action</th>
                    <th>Target</th>
                    <th>Detail</th>
                  </tr>
                </thead>
                <tbody>
                  {data.auditLogs.map((a) => (
                    <tr key={a.id}>
                      <td className="small" style={{ whiteSpace: "nowrap" }}>{formatUtcTimestamp(a.createdAt)}</td>
                      <td style={{ fontWeight: 600 }}>{a.actor}</td>
                      <td><span className="pill gray">{a.role}</span></td>
                      <td className="mono">{a.action}</td>
                      <td className="mono">{a.target}</td>
                      <td className="small">{a.detail}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {editingIssue && (
        <IssueEditModal
          issue={editingIssue}
          canWrite={canWrite}
          isAdmin={isAdmin}
          onClose={() => setEditingIssue(null)}
          onSaved={async (issueId) => {
            setEditingIssue(null);
            await reload();
            flash(`Updated ${issueId}`);
          }}
          onDeleted={async (issueId) => {
            setEditingIssue(null);
            await reload();
            flash(`Deleted ${issueId}`);
          }}
        />
      )}

      {toast && (
        <div
          role="status"
          style={{
            position: "fixed",
            right: 20,
            bottom: 20,
            background: toast.err ? "#991b1b" : "#18181b",
            color: "#fff",
            padding: "10px 14px",
            borderRadius: 8,
            fontSize: 13,
            zIndex: 70,
            maxWidth: "calc(100vw - 40px)",
            boxShadow: "0 8px 24px rgba(0, 0, 0, 0.2)",
          }}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}
