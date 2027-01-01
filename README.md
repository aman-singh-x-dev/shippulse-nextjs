# ShipPulse Workspace (`shippulse-nextjs`)

**Live Demo:** [shippulse-nextjs.onrender.com](https://shippulse-nextjs.onrender.com) · **Repository:** [github.com/aman-singh-x-dev/shippulse-nextjs](https://github.com/aman-singh-x-dev/shippulse-nextjs)

Full-stack **Next.js 15 App Router + strict TypeScript + Drizzle ORM (`@libsql/client` SQLite) + Zod** engineering release, incident MTTR, and HMAC-signed webhook tracker.

## Core Capabilities

- **Strict TypeScript & Schema Validation (`src/lib/validation.ts`):** End-to-end typed Next.js Route Handlers backed by `Zod` schemas.
- **HMAC Session Auth & RBAC (`src/lib/security.ts`):** Signed `HttpOnly` session cookies supporting `ADMIN`, `ENGINEER`, and read-only `VIEWER` role enforcement across mutations + immutable audit trail.
- **Drizzle ORM + Auto-Seeded SQLite (`src/db/schema.ts`, `src/db/client.ts`):** Typed relational tables (`issues`, `incidents`, `webhooks`, `webhook_deliveries`, `audit_logs`) with zero external DB setup required.
- **Incident MTTR & Signed Webhooks:** Live MTTR calculation from resolved timestamps and constant-time HMAC-SHA256 payload signing (`signHmacSha256` / `verifyHmacSha256`).

## Run Locally

```bash
npm install
npm run typecheck
npm test
npm run dev
```

## API Reference

| Endpoint | Method | Purpose |
| :--- | :--- | :--- |
| `/api/health` | `GET` | Service health check |
| `/api/workspace` | `GET` | Hydrated sprint issues, incidents, redacted webhooks, KPIs, and audit trail |
| `/api/issues` | `POST` | Create issue (RBAC: `ADMIN` / `ENGINEER`) |
| `/api/issues/[id]` | `GET` / `PATCH` / `DELETE` | Fetch, update, or remove issue with audit logging |
| `/api/incidents` | `POST` | Open a new SEV-1/2/3 incident |
| `/api/incidents/[id]` | `GET` / `PATCH` | Fetch or update incident status and root cause |
| `/api/incidents/stats` | `GET` | Incident counts by severity/status plus live MTTR |
| `/api/audit` | `GET` | Filtered audit log (`?role=&action=&limit=`) |
| `/api/export/csv` | `GET` | Formula-safe RFC 4180 CSV export (`?type=issues\|incidents\|audit`) |
| `/api/export/json` | `GET` | Structured JSON snapshot of issues, incidents, and audit logs |
| `/api/webhooks/verify` | `POST` | Constant-time HMAC-SHA256 webhook signature verifier |
| `/api/webhooks/stats` | `GET` | Webhook enabled counts and delivery success/failure metrics |
| `/api/audit/stats` | `GET` | Audit event counts grouped by role and action |
| `/api/issues/stats` | `GET` | Issue counts and story points by status and priority |

## RBAC Roles

| Role | Permissions |
| :--- | :--- |
| `ADMIN` | Full access: issues, incidents, webhooks, audit logs, workspace reset |
| `ENGINEER` | Create/edit issues and incidents, read workspace and exports |
| `VIEWER` | Read-only access; mutating routes return HTTP `403` |
