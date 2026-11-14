import type { Metadata } from "next";

// The admin panel is for the person who runs Neravu: never indexed, never linked from the app.
export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };

export default function AdminRoot({ children }: { children: React.ReactNode }) {
  return <div className="min-h-screen bg-canvas">{children}</div>;
}
