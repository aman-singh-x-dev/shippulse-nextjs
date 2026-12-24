import { NextResponse } from "next/server";
import { seedWorkspace } from "@/db/client";
import { getCurrentUser } from "@/lib/auth-server";
import { canManageAdmin } from "@/lib/security";

export async function POST() {
  const user = await getCurrentUser();
  if (!canManageAdmin(user.role)) {
    return NextResponse.json({ error: "Only ADMIN can reset demo workspace" }, { status: 403 });
  }
  await seedWorkspace(true);
  return NextResponse.json({ status: "reset" });
}
