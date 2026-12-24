import { cookies } from "next/headers";
import { DEMO_USERS, parseSessionToken, type SessionUser } from "./security";

export const SESSION_COOKIE = "shippulse_session";

export async function getCurrentUser(): Promise<SessionUser> {
  const jar = await cookies();
  const raw = jar.get(SESSION_COOKIE)?.value;
  const parsed = parseSessionToken(raw);
  if (parsed) return parsed;
  // Transparent demo workspace session defaults to ENGINEER if no cookie is set yet.
  return {
    ...DEMO_USERS.ENGINEER,
    exp: Math.floor(Date.now() / 1000) + 3600,
  };
}
