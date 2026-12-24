import crypto from "node:crypto";

export type UserRole = "ADMIN" | "ENGINEER" | "VIEWER";

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  exp: number;
}

export const DEMO_USERS: Record<UserRole, Omit<SessionUser, "exp">> = {
  ADMIN: {
    id: "USR-ADMIN",
    name: "Aman Singh",
    email: "aman@shippulse.dev",
    role: "ADMIN",
  },
  ENGINEER: {
    id: "USR-ENG",
    name: "Riya Deshmukh",
    email: "riya@shippulse.dev",
    role: "ENGINEER",
  },
  VIEWER: {
    id: "USR-VIEW",
    name: "Guest Reviewer",
    email: "viewer@shippulse.dev",
    role: "VIEWER",
  },
};

function getSigningSecret(): string {
  return process.env.SESSION_SECRET || "shippulse-local-dev-secret-change-in-prod";
}

export function signHmacSha256(payload: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(payload).digest("hex");
}

export function verifyHmacSha256(payload: string, signatureHex: string, secret: string): boolean {
  const expected = signHmacSha256(payload, secret);
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(signatureHex, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function createSessionToken(user: Omit<SessionUser, "exp">, ttlSeconds = 86400): string {
  const full: SessionUser = { ...user, exp: Math.floor(Date.now() / 1000) + ttlSeconds };
  const encoded = Buffer.from(JSON.stringify(full), "utf8").toString("base64url");
  const sig = signHmacSha256(encoded, getSigningSecret());
  return `${encoded}.${sig}`;
}

export function parseSessionToken(token: string | undefined): SessionUser | null {
  if (!token || !token.includes(".")) return null;
  const [encoded, sig] = token.split(".", 2);
  if (!encoded || !sig) return null;
  if (!verifyHmacSha256(encoded, sig, getSigningSecret())) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as SessionUser;
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) return null;
    if (!["ADMIN", "ENGINEER", "VIEWER"].includes(parsed.role)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function canWriteIssues(role: UserRole): boolean {
  return role === "ADMIN" || role === "ENGINEER";
}

export function canManageAdmin(role: UserRole): boolean {
  return role === "ADMIN";
}

export function toPublicWebhook<T extends { signingSecret: string }>(
  webhook: T
): Omit<T, "signingSecret"> & { signingSecretMasked: string } {
  const { signingSecret, ...safe } = webhook;
  return {
    ...safe,
    signingSecretMasked: `${signingSecret.slice(0, 12)}...`,
  };
}
