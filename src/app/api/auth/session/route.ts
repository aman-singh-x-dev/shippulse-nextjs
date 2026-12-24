import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser, SESSION_COOKIE } from "@/lib/auth-server";
import { createSessionToken, DEMO_USERS } from "@/lib/security";

const roleSwitchSchema = z.object({
  role: z.enum(["ADMIN", "ENGINEER", "VIEWER"]),
});

export async function GET() {
  const user = await getCurrentUser();
  return NextResponse.json({ user });
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = roleSwitchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid role" }, { status: 400 });
  }
  const baseUser = DEMO_USERS[parsed.data.role];
  const token = createSessionToken(baseUser);
  const res = NextResponse.json({ user: baseUser });
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 86400,
  });
  return res;
}
