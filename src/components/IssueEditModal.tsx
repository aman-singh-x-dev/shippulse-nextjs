"use client";

import { useEffect, useState } from "react";
import { Lock, Save, Trash2, X } from "lucide-react";

export interface EditableIssue {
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

const STATUSES = ["BACKLOG", "IN_PROGRESS", "IN_REVIEW", "DONE"] as const;
const PRIORITIES = ["LOW", "MEDIUM", "HIGH", "URGENT"] as const;
const STORY_POINTS = [1, 2, 3, 5, 8, 13, 21] as const;

interface IssueEditModalProps {
  issue: EditableIssue;
  canWrite: boolean;
  isAdmin: boolean;
  onClose: () => void;
  onSaved: (issueId: string) => Promise<void>;
  onDeleted: (issueId: string) => Promise<void>;
}

export default function IssueEditModal({
  issue,
  canWrite,
  isAdmin,
  onClose,
  onSaved,
  onDeleted,
}: IssueEditModalProps) {
  const [title, setTitle] = useState(issue.title);
  const [description, setDescription] = useState(issue.description);
  const [status, setStatus] = useState(issue.status);
  const [priority, setPriority] = useState(issue.priority);
  const [assignee, setAssignee] = useState(issue.assignee);
  const [storyPoints, setStoryPoints] = useState(issue.storyPoints);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !saving && !deleting) {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, saving, deleting]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!canWrite || saving) return;
    setError(null);
    setSaving(true);
    try {
      const res = await fetch(`/api/issues/${encodeURIComponent(issue.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          description,
          status,
          priority,
          assignee,
          storyPoints,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body.error || "Failed to save issue changes.");
        return;
      }
      await onSaved(issue.id);
    } catch {
      setError("Network error while saving issue.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!isAdmin || deleting) return;
    setError(null);
    setDeleting(true);
    try {
      const res = await fetch(`/api/issues/${encodeURIComponent(issue.id)}`, {
        method: "DELETE",
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body.error || "Failed to delete issue.");
        return;
      }
      await onDeleted(issue.id);
    } catch {
      setError("Network error while deleting issue.");
    } finally {
      setDeleting(false);
    }
  }

  const readOnlyTooltip = !canWrite ? "Read-only in VIEWER role (switch to ENGINEER or ADMIN)" : undefined;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="issue-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving && !deleting) onClose();
      }}
    >
      <div className="modal-panel">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, marginBottom: 14 }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
              <span className="mono pill indigo">{issue.id}</span>
              <span className="small">{issue.sprint}</span>
            </div>
            <h2 id="issue-modal-title" style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
              Issue Detail &amp; Edit
            </h2>
          </div>
          <button
            type="button"
            className="btn sm"
            aria-label="Close issue modal"
            onClick={onClose}
            disabled={saving || deleting}
          >
            <X size={14} />
          </button>
        </div>

        {!canWrite && (
          <div className="rbac-banner" style={{ marginBottom: 14 }}>
            <Lock size={15} style={{ flexShrink: 0 }} />
            <span>VIEWER role is read-only. Editing is disabled in UI and enforced as HTTP 403 on the server.</span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            style={{
              padding: "9px 12px",
              borderRadius: 8,
              background: "var(--red-soft)",
              border: "1px solid #fecaca",
              color: "var(--red)",
              fontSize: 13,
              marginBottom: 14,
            }}
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSave} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <span className="small" style={{ fontWeight: 600, color: "var(--soft)" }}>Title</span>
            <input
              className="input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              disabled={!canWrite || saving}
              title={readOnlyTooltip}
              minLength={3}
              maxLength={140}
              required
            />
          </label>

          <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <span className="small" style={{ fontWeight: 600, color: "var(--soft)" }}>Description</span>
            <textarea
              className="textarea"
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={!canWrite || saving}
              title={readOnlyTooltip}
              minLength={4}
              maxLength={1200}
              required
            />
          </label>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
            <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span className="small" style={{ fontWeight: 600, color: "var(--soft)" }}>Status</span>
              <select
                className="select"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                disabled={!canWrite || saving}
                title={readOnlyTooltip}
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s}>{s.replace("_", " ")}</option>
                ))}
              </select>
            </label>

            <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span className="small" style={{ fontWeight: 600, color: "var(--soft)" }}>Priority</span>
              <select
                className="select"
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                disabled={!canWrite || saving}
                title={readOnlyTooltip}
              >
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </label>

            <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span className="small" style={{ fontWeight: 600, color: "var(--soft)" }}>Assignee</span>
              <input
                className="input"
                value={assignee}
                onChange={(e) => setAssignee(e.target.value)}
                disabled={!canWrite || saving}
                title={readOnlyTooltip}
                minLength={2}
                maxLength={60}
                required
              />
            </label>

            <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span className="small" style={{ fontWeight: 600, color: "var(--soft)" }}>Story Points</span>
              <select
                className="select"
                value={storyPoints}
                onChange={(e) => setStoryPoints(Number(e.target.value))}
                disabled={!canWrite || saving}
                title={readOnlyTooltip}
              >
                {STORY_POINTS.map((pt) => (
                  <option key={pt} value={pt}>{pt} pts</option>
                ))}
              </select>
            </label>
          </div>

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 8,
              padding: "8px 10px",
              background: "var(--alt)",
              borderRadius: 8,
            }}
          >
            <span className="small">Created: {new Date(issue.createdAt).toLocaleString()}</span>
            <span className="small">Updated: {new Date(issue.updatedAt).toLocaleString()}</span>
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", marginTop: 4 }}>
            <button
              type="button"
              className="btn danger sm"
              onClick={handleDelete}
              disabled={!isAdmin || deleting || saving}
              title={!isAdmin ? "Requires ADMIN role to delete issues" : "Delete issue permanently"}
            >
              <Trash2 size={13} /> {deleting ? "Deleting..." : "Delete Issue"}
            </button>

            <div style={{ display: "flex", gap: 8 }}>
              <button type="button" className="btn" onClick={onClose} disabled={saving || deleting}>
                Cancel
              </button>
              <button
                type="submit"
                className="btn primary"
                disabled={!canWrite || saving || deleting}
                title={readOnlyTooltip}
              >
                <Save size={14} /> {saving ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
