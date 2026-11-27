import Link from "next/link";
import { adminSignOut } from "@/app/actions/admin";
import { requireAdmin } from "@/lib/admin-auth";
import { LogoMark } from "@/components/logo";
import { db } from "@/lib/db";

const LINKS = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/approvals", label: "Approvals" },
  { href: "/admin/owners", label: "Owners" },
  { href: "/admin/billing", label: "Billing" },
  { href: "/admin/health", label: "Health" },
  { href: "/admin/whatsapp", label: "WhatsApp" },
  { href: "/admin/log", label: "Log" },
];

/** Every page in the panel sits under this layout, so none of them can be opened without signing in. */
export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const who = await requireAdmin();
  const waiting = await db.owner.count({ where: { approvalStatus: "PENDING" } });
  return (
    <>
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-2 font-bold text-brand-900">
              <LogoMark className="h-7 w-7" /> Admin
            </span>
            <nav className="flex gap-1" aria-label="Admin">
              {LINKS.map((l) => (
                <Link key={l.href} href={l.href} className="rounded-lg px-3 py-1.5 text-sm font-semibold text-brand-700 hover:bg-brand-50">
                  {l.label}
                  {l.href === "/admin/approvals" && waiting > 0 && (
                    <span className="ml-1.5 rounded-full bg-red-700 px-2 py-0.5 text-xs font-bold text-white" data-testid="approvals-count">{waiting}</span>
                  )}
                </Link>
              ))}
            </nav>
          </div>
          <form action={adminSignOut} className="flex items-center gap-3 text-sm text-muted">
            <span>{who}</span>
            <button type="submit" className="btn-secondary btn-sm" data-testid="admin-signout">Sign out</button>
          </form>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </>
  );
}
