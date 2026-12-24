import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ShipPulse — Engineering Sprint, Incident & Webhook Workspace",
  description: "Full-stack Next.js App Router + strict TypeScript + Drizzle SQLite engineering tracker with RBAC and HMAC webhooks.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
