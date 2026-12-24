# ShipPulse Workspace (`shippulse-nextjs`)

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
