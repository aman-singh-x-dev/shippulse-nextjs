"use client";

import { useState } from "react";
import { Activity, AlertTriangle, CheckCircle2, KeyRound, Layers, Plus, RefreshCw, Shield, Webhook } from "lucide-react";
import type { UserRole } from "@/lib/security";

export interface IssueRow {
  id: string;
  title: string;
  description: string;
  status: string;
  priority: string;
  assignee: string;
  sprint: string;
  storyPoints: number;
  createdAt: string;
  updatedAt: string;
}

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

export default function WorkspaceClient({ initial }: { initial: WorkspacePayload }) {
  const [data, setData] = useState<WorkspacePayload>(initial);
  const [tab, setTab] = useState<"board" | "incidents" | "webhooks" | "audit">("board");
  const [toast, setToast] = useState<{ msg: string; err?: boolean } | null>(null);
  const [newTitle, setNewTitle] = useState("");
  const [newPriority, setNewPriority] = useState("HIGH");
  const [newPoints, setNewPoints] = useState(3);
  const [incTitle, setIncTitle] = useState("");
  const [incService, setIncService] = useState("");
  const [incSeverity, setIncSeverity] = useState("SEV-2");
  const [incCause, setIncCause] = useState("");
  const [whLabel, setWhLabel] = useState("");
  const [whUrl, setWhUrl] = useState("https://httpbin.org/post");

  function flash(msg: string, err = false) {
    setToast({ msg, err });
    setTimeout(() => setToast(null), 3500);
  }

  async function reload() {
    const res = await fetch("/api/workspace", { cache: "no-store" });
    if (res.ok) setData(await res.json());
  }

  async function switchRole(role: UserRole) {
    const res = await fetch("/api/auth/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role }),
    });
    if (!res.ok) return flash("Role switch failed", true);
    await reload();
    flash(`Signed in as ${role} (HMAC session cookie updated).`);
  }

  async function createIssue(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/issues", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: newTitle, priority: newPriority, storyPoints: newPoints }),
    });
    const body = await res.json();
    if (!res.ok) return flash(body.error || "Failed to create issue", true);
    setNewTitle("");
    await reload();
    flash(`Created ${body.issue.id}`);
  }

  async function moveIssue(id: string, status: string) {
    const res = await fetch(`/api/issues/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    const body = await res.json();
    if (!res.ok) return flash(body.error || "Update blocked", true);
    await reload();
    flash(`Moved ${id} to ${status}`);
  }

  async function deleteIssue(id: string) {
    const res = await fetch(`/api/issues/${encodeURIComponent(id)}`, { method: "DELETE" });
    const body = await res.json();
    if (!res.ok) return flash(body.error || "Delete failed", true);
    await reload();
    flash(`Deleted ${id}`);
  }

  async function declareIncident(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/incidents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: incTitle, service: incService, severity: incSeverity, rootCause: incCause }),
    });
    const body = await res.json();
    if (!res.ok) return flash(body.error || "Failed", true);
    setIncTitle(""); setIncService(""); setIncCause("");
    await reload();
    flash(`Declared ${body.incident.id}`);
  }

  async function resolveIncident(id: string) {
    const res = await fetch(`/api/incidents/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "RESOLVED" }),
    });
    const body = await res.json();
    if (!res.ok) return flash(body.error || "Update failed", true);
    await reload();
    flash(`Resolved ${id} — MTTR updated.`);
  }

  async function registerWebhook(e: React.FormEvent) {
    e.preventDefault();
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
  }

  async function dispatchWebhook(webhookId: string) {
    const res = await fetch("/api/webhooks/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ webhookId }),
    });
    const body = await res.json();
    if (!res.ok) return flash(body.error || "Dispatch failed", true);
    await reload();
    flash(`Dispatched HMAC-SHA256 signed payload (${body.signature.slice(0, 12)}...).`);
  }

  async function resetDemo() {
    const res = await fetch("/api/reset", { method: "POST" });
    const body = await res.json();
    if (!res.ok) return flash(body.error || "Only ADMIN can reset", true);
    await reload();
    flash("Reset Sprint 14 workspace data.");
  }

  const priorityPill = (p: string) =>
    p === "URGENT" ? "pill red" : p === "HIGH" ? "pill amber" : p === "MEDIUM" ? "pill indigo" : "pill gray";

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <header style={{ background: "#18181b", color: "#fafafa", borderBottom: "1px solid #27272a", padding: "13px 24px", display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ width: 32, height: 32, borderRadius: 8, background: "#4338ca", display: "grid", placeItems: "center" }}>
            <Layers size={17} color="#fff" />
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: 15 }}>ShipPulse Workspace</div>
            <div style={{ fontSize: 11.5, color: "#a1a1aa" }}>Next.js App Router • Strict TypeScript • Drizzle SQLite • RBAC</div>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span className="pill indigo" style={{ background: "#312e81", color: "#e0e7ff", borderColor: "#4f46e5" }}>
            <KeyRound size={12} style={{ marginRight: 4 }} /> Role: {data.user.role}
          </span>
          <select
            aria-label="Switch active demo role"
            value={data.user.role}
            onChange={(e) => switchRole(e.target.value as UserRole)}
            style={{ background: "#27272a", color: "#fafafa", border: "1px solid #3f3f46", borderRadius: 7, padding: "5px 9px", fontSize: 12.5 }}
          >
            <option value="ADMIN">Switch Role: ADMIN</option>
            <option value="ENGINEER">Switch Role: ENGINEER</option>
            <option value="VIEWER">Switch Role: VIEWER (Read-Only)</option>
          </select>
          <button className="btn sm" style={{ background: "#27272a", color: "#fafafa", borderColor: "#3f3f46" }} onClick={resetDemo}>
            <RefreshCw size={12} /> Reset Sprint
          </button>
        </div>
      </header>

      <div style={{ maxWidth: 1360, width: "100%", margin: "0 auto", padding: "20px 22px 48px" }}>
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
          <button className={`btn ${tab === "board" ? "primary" : ""}`} onClick={() => setTab("board")}><CheckCircle2 size={14} /> Sprint Board</button>
          <button className={`btn ${tab === "incidents" ? "primary" : ""}`} onClick={() => setTab("incidents")}><AlertTriangle size={14} /> Incidents &amp; MTTR</button>
          <button className={`btn ${tab === "webhooks" ? "primary" : ""}`} onClick={() => setTab("webhooks")}><Webhook size={14} /> Signed Webhooks</button>
          <button className={`btn ${tab === "audit" ? "primary" : ""}`} onClick={() => setTab("audit")}><Shield size={14} /> RBAC Audit Log</button>
        </div>

        {tab === "board" && (
          <div>
            <form onSubmit={createIssue} className="card" style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", marginBottom: 16 }}>
              <input className="input" style={{ flex: 1, minWidth: 220 }} placeholder="New engineering task title..." value={newTitle} onChange={(e) => setNewTitle(e.target.value)} required />
              <select className="select" style={{ maxWidth: 145 }} value={newPriority} onChange={(e) => setNewPriority(e.target.value)}>
                <option value="LOW">LOW</option>
                <option value="MEDIUM">MEDIUM</option>
                <option value="HIGH">HIGH</option>
                <option value="URGENT">URGENT</option>
              </select>
              <select className="select" style={{ maxWidth: 115 }} value={newPoints} onChange={(e) => setNewPoints(Number(e.target.value))}>
                {[1, 2, 3, 5, 8].map((pt) => <option key={pt} value={pt}>{pt} pts</option>)}
              </select>
              <button className="btn primary" type="submit"><Plus size={14} /> Create Issue</button>
            </form>

            <div className="sp-board" style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 14 }}>
              {STATUSES.map((col) => {
                const colItems = data.issues.filter((i) => i.status === col);
                return (
                  <div key={col} className="card" style={{ background: "#f4f4f5" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                      <span className="mono" style={{ fontWeight: 700 }}>{col.replace("_", " ")}</span>
                      <span className="pill gray">{colItems.length}</span>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                      {colItems.map((item) => (
                        <div key={item.id} className="card" style={{ padding: 12 }}>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                            <span className="mono small">{item.id}</span>
                            <span className={priorityPill(item.priority)}>{item.priority}</span>
                          </div>
                          <div style={{ fontWeight: 600, fontSize: 13.5, marginBottom: 4 }}>{item.title}</div>
                          <div className="small" style={{ marginBottom: 8 }}>{item.assignee} • {item.storyPoints} pts</div>
                          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                            <select className="select" style={{ padding: "4px 6px", fontSize: 12, flex: 1 }} value={item.status} onChange={(e) => moveIssue(item.id, e.target.value)}>
                              {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                            </select>
                            {data.user.role === "ADMIN" && (
                              <button type="button" className="btn sm danger" onClick={() => deleteIssue(item.id)}>Del</button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === "incidents" && (
          <div className="sp-grid-2" style={{ display: "grid", gridTemplateColumns: "1.3fr 0.7fr", gap: 16 }}>
            <div className="card">
              <h2 style={{ margin: "0 0 12px", fontSize: 15 }}>Incident &amp; SLO Ledger</h2>
              <table className="tbl">
                <thead><tr><th>ID</th><th>Incident</th><th>Service</th><th>Severity</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>
                  {data.incidents.map((inc) => (
                    <tr key={inc.id}>
                      <td className="mono">{inc.id}</td>
                      <td><div style={{ fontWeight: 600 }}>{inc.title}</div><div className="small">{inc.rootCause}</div></td>
                      <td className="mono">{inc.service}</td>
                      <td><span className={inc.severity === "SEV-1" ? "pill red" : "pill amber"}>{inc.severity}</span></td>
                      <td><span className={inc.status === "RESOLVED" ? "pill green" : "pill red"}>{inc.status}</span></td>
                      <td>{inc.status !== "RESOLVED" ? <button className="btn sm primary" onClick={() => resolveIncident(inc.id)}>Resolve</button> : <span className="small">Closed</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <form onSubmit={declareIncident} className="card" style={{ height: "fit-content", display: "flex", flexDirection: "column", gap: 10 }}>
              <h3 style={{ margin: 0, fontSize: 15 }}><Activity size={15} style={{ verticalAlign: "middle", marginRight: 5 }} />Declare Incident</h3>
              <input className="input" placeholder="Incident title..." value={incTitle} onChange={(e) => setIncTitle(e.target.value)} required />
              <input className="input mono" placeholder="Affected service (e.g. rag-api)" value={incService} onChange={(e) => setIncService(e.target.value)} required />
              <select className="select" value={incSeverity} onChange={(e) => setIncSeverity(e.target.value)}>
                <option value="SEV-1">SEV-1 (Critical)</option>
                <option value="SEV-2">SEV-2 (Degraded)</option>
                <option value="SEV-3">SEV-3 (Minor)</option>
              </select>
              <textarea className="textarea" rows={3} placeholder="Initial root cause / mitigation notes..." value={incCause} onChange={(e) => setIncCause(e.target.value)} required />
              <button className="btn danger" type="submit">Open Incident</button>
            </form>
          </div>
        )}

        {tab === "webhooks" && (
          <div className="sp-grid-2" style={{ display: "grid", gridTemplateColumns: "1.25fr 0.75fr", gap: 16 }}>
            <div className="card">
              <h2 style={{ margin: "0 0 10px", fontSize: 15 }}>Registered Sinks &amp; Signed Deliveries</h2>
              {data.webhooks.map((w) => (
                <div key={w.id} style={{ padding: "10px 0", borderBottom: "1px solid var(--line)", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  <div>
                    <div style={{ fontWeight: 600 }}>{w.label} <span className="mono small">({w.id})</span></div>
                    <div className="mono small">{w.targetUrl} • Secret {w.signingSecretMasked}</div>
                  </div>
                  <button className="btn sm primary" onClick={() => dispatchWebhook(w.id)}>Dispatch Signed Test</button>
                </div>
              ))}
              <h3 style={{ margin: "16px 0 8px", fontSize: 13.5 }}>Recent HMAC-SHA256 Dispatches</h3>
              <table className="tbl">
                <thead><tr><th>Webhook</th><th>Event</th><th>X-ShipPulse-Signature</th><th>Status</th></tr></thead>
                <tbody>
                  {data.deliveries.map((d) => (
                    <tr key={d.id}>
                      <td className="mono">{d.webhookId}</td>
                      <td className="mono">{d.eventType}</td>
                      <td className="mono">{d.signature.slice(0, 22)}...</td>
                      <td><span className="pill green">{d.statusCode} {d.mode}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <form onSubmit={registerWebhook} className="card" style={{ height: "fit-content", display: "flex", flexDirection: "column", gap: 10 }}>
              <h3 style={{ margin: 0, fontSize: 15 }}>Register Outbound Webhook (ADMIN)</h3>
              <input className="input" placeholder="Sink label (e.g. PagerDuty)" value={whLabel} onChange={(e) => setWhLabel(e.target.value)} required />
              <input className="input mono" placeholder="https://..." value={whUrl} onChange={(e) => setWhUrl(e.target.value)} required />
              <button className="btn primary" type="submit">Create Signed Endpoint</button>
            </form>
          </div>
        )}

        {tab === "audit" && (
          <div className="card">
            <h2 style={{ margin: "0 0 12px", fontSize: 15 }}>RBAC Mutation Audit Log</h2>
            <table className="tbl">
              <thead><tr><th>Time</th><th>Actor</th><th>Role</th><th>Action</th><th>Target</th><th>Detail</th></tr></thead>
              <tbody>
                {data.auditLogs.map((a) => (
                  <tr key={a.id}>
                    <td className="small">{new Date(a.createdAt).toLocaleString()}</td>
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
        )}
      </div>

      {toast && (
        <div style={{ position: "fixed", right: 20, bottom: 20, background: toast.err ? "#991b1b" : "#18181b", color: "#fff", padding: "10px 14px", borderRadius: 8, fontSize: 13, zIndex: 50 }}>
          {toast.msg}
        </div>
      )}
    </div>
  );
}
