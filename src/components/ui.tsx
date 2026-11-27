import Link from "next/link";
import type { ReactNode } from "react";
import { AppIcon, Glyph } from "@/components/icons";
import { BackLink } from "@/components/back-link";

export function PageHeader({
  title,
  subtitle,
  actions,
  back,
}: {
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  back?: { href: string; label: string };
}) {
  return (
    <div className="mb-4 flex flex-col gap-2 sm:mb-6 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {back && (
          // Goes to the page the person was just on; `back.href` is where it goes when they opened this page fresh.
          <BackLink fallback={back.href} className="-mb-1 inline-flex min-h-11 items-center text-sm text-brand-600 hover:underline" />
        )}
        <h1 className="text-xl font-bold tracking-tight text-brand-900 sm:text-2xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2 [&>*]:grow sm:[&>*]:grow-0">{actions}</div>}
    </div>
  );
}

export function Card({
  title,
  action,
  children,
  className = "",
  padded = true,
}: {
  title?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  padded?: boolean;
}) {
  return (
    <section className={`card ${className}`}>
      {title && (
        <header className="flex items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5 sm:py-3.5">
          <h2 className="text-base font-semibold sm:text-sm text-brand-900">{title}</h2>
          {action}
        </header>
      )}
      <div className={padded ? "p-4 sm:p-5" : ""}>{children}</div>
    </section>
  );
}

export function Stat({
  label,
  value,
  hint,
  tone = "default",
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: "default" | "warn" | "good" | "brand";
}) {
  const tones = {
    default: "bg-white",
    warn: "bg-marigold-100/60 border-marigold-400/40",
    good: "bg-brand-50 border-brand-100",
    brand: "bg-brand-600 border-brand-600 text-white",
  } as const;
  return (
    <div className={`card p-3 sm:p-4 ${tones[tone]}`}>
      <p className={`text-sm font-medium ${tone === "brand" ? "text-brand-100" : "text-muted"}`}>
        {label}
      </p>
      <p className="mt-0.5 text-xl font-bold sm:mt-1.5 sm:text-2xl tracking-tight">{value}</p>
      {hint && (
        <p className={`mt-0.5 text-xs ${tone === "brand" ? "text-brand-100" : "text-muted"}`}>{hint}</p>
      )}
    </div>
  );
}

const badgeTones = {
  gray: "bg-canvas text-muted ring-line",
  green: "bg-brand-50 text-brand-700 ring-brand-100",
  amber: "bg-marigold-100 text-marigold-700 ring-marigold-400/40",
  red: "bg-red-50 text-red-700 ring-red-200",
} as const;

export function Badge({
  children,
  tone = "gray",
}: {
  children: ReactNode;
  tone?: keyof typeof badgeTones;
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${badgeTones[tone]}`}
    >
      {children}
    </span>
  );
}

export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-dashed border-line bg-canvas/50 px-6 py-10 text-center">
      <p className="font-semibold text-brand-900">{title}</p>
      {body && <p className="mx-auto mt-1 max-w-md text-sm text-muted">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Field({
  label,
  children,
  hint,
  className = "",
}: {
  label: string;
  children: ReactNode;
  hint?: ReactNode;
  className?: string;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="label">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

/**
 * A tile: one number with its label, optionally a progress bar, and (with href) the whole tile is a link.
 * The building block of the dashboard and of tile menus.
 */
/**
 * Colour coding on the owner dashboard. Each section has its own colour (blue, orange, teal, violet, indigo, rose) so you can tell where you are at a glance.
 * Inside a section: the total of that section is a solid block of the section's colour; every other tile is a pale tint of it; and the number's
 * own colour says how it is going: green fine, amber to watch, red a problem.
 */
export type Accent = "blue" | "orange" | "teal" | "violet" | "indigo" | "rose";
const ACCENT = {
  blue: { tint: "bg-brand-50 border-brand-100", solid: "bg-brand-600 border-brand-600", bar: "border-l-brand-600", text: "text-brand-700" },
  orange: { tint: "bg-orange-50 border-orange-100", solid: "bg-orange-600 border-orange-600", bar: "border-l-orange-500", text: "text-orange-800" },
  teal: { tint: "bg-teal-50 border-teal-100", solid: "bg-teal-700 border-teal-700", bar: "border-l-teal-600", text: "text-teal-800" },
  indigo: { tint: "bg-indigo-50 border-indigo-100", solid: "bg-indigo-700 border-indigo-700", bar: "border-l-indigo-600", text: "text-indigo-800" },
  rose: { tint: "bg-rose-50 border-rose-100", solid: "bg-rose-700 border-rose-700", bar: "border-l-rose-600", text: "text-rose-800" },
  violet: { tint: "bg-violet-50 border-violet-100", solid: "bg-violet-700 border-violet-700", bar: "border-l-violet-600", text: "text-violet-800" },
} as const;
export const accentText = (a: Accent) => ACCENT[a].text;
const STATUS_TEXT = { good: "text-green-700", warn: "text-amber-700", bad: "text-red-700" } as const;

export function Tile({
  label,
  value,
  hint,
  href,
  tone = "default",
  progress,
  icon,
  dense = false,
  className = "",
  accent,
  total = false,
  status,
}: {
  /** The section's colour. With it, `tone` is ignored. */
  accent?: Accent;
  /** The total (or the result) of its section: a solid block of the section's colour. A problem (status "bad") turns it red. */
  total?: boolean;
  /** How this number is going: good (green), warn (amber), bad (red). Left out, the number stays dark. */
  status?: "good" | "warn" | "bad";
  label: ReactNode;
  value: ReactNode;
  hint?: ReactNode;
  href?: string;
  tone?: "default" | "plain" | "warn" | "good" | "brand" | "red";
  /** 0 to 100 */
  progress?: number;
  icon?: ReactNode;
  /** Smaller, for packing many numbers into one section */
  dense?: boolean;
  className?: string;
}) {
  const tones = {
    default: "bg-white border-line",
    plain: "bg-canvas border-transparent",
    warn: "bg-marigold-100/70 border-marigold-400/50",
    good: "bg-brand-50 border-brand-100",
    brand: "bg-brand-600 border-brand-600 text-white",
    red: "bg-red-50 border-red-200",
  } as const;
  const solid = !!accent && total;
  // A total that is a problem (money left below zero) turns red instead of the section colour.
  const solidClass = status === "bad" ? "bg-red-600 border-red-600" : accent ? ACCENT[accent].solid : "";
  const surface = accent ? (solid ? `${solidClass} text-white` : ACCENT[accent].tint) : tones[tone];
  const light = tone === "brand" || solid;
  const sub = light ? "text-white/85" : "text-muted";
  const body = (
    <>
      <p className={`flex items-start gap-1.5 font-medium ${dense ? "text-xs" : "text-sm"} ${sub}`}>
        {icon}
        <span className={dense ? "line-clamp-2 leading-tight" : "truncate"}>{label}</span>
      </p>
      <p className={`font-bold tracking-tight ${dense ? "mt-0.5 text-xl" : "mt-1 text-2xl"} ${accent && !solid && status ? STATUS_TEXT[status] : ""}`}>{value}</p>
      {progress !== undefined && (
        <div className={`mt-2 h-1.5 overflow-hidden rounded-full ${light ? "bg-white/25" : accent ? "bg-white" : "bg-canvas"}`} aria-hidden>
          <div className={`h-full rounded-full ${light ? "bg-white" : "bg-brand-500"}`} style={{ width: `${Math.max(0, Math.min(100, progress))}%` }} />
        </div>
      )}
      {hint && <p className={`mt-1.5 text-xs ${sub}`}>{hint}</p>}
    </>
  );
  const cls = `block border ${dense ? "rounded-xl p-2.5 sm:p-3" : "rounded-2xl p-3.5 shadow-xs sm:p-4"} ${surface} ${href ? "transition hover:shadow-sm active:scale-[0.99]" : ""} ${className}`;
  return href ? (
    <Link href={href} className={cls}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/** The inside of a tile button: an icon, a title and a short hint. */
export function TileLabel({ icon, title, hint }: { icon: ReactNode; title: ReactNode; hint?: ReactNode }) {
  return (
    <span className="flex flex-col items-start gap-1 text-left">
      <span className="text-brand-700">{typeof icon === "string" ? <Glyph g={icon} className="h-8 w-8" /> : icon}</span>
      <span className="text-base font-semibold text-brand-900">{title}</span>
      {hint && <span className="text-xs font-normal text-muted">{hint}</span>}
    </span>
  );
}

/** Class for a tile that is a button or a link. */
export const TILE_CLASS = "card flex min-h-28 w-full flex-col justify-between gap-2 p-4 text-left transition hover:bg-brand-50 active:scale-[0.99]";

/** A labelled panel that groups related numbers on the dashboard. */
export function Section({ title, sub, action, children, className = "", testid, accent }: { accent?: Accent; title: ReactNode; /** One plain sentence under the title: what this group of numbers is. */ sub?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; testid?: string }) {
  return (
    <section data-testid={testid} className={`rounded-2xl border border-line bg-white p-3 shadow-xs sm:p-4 ${accent ? `border-l-4 ${ACCENT[accent].bar}` : ""} ${className}`}>
      <div className={`${sub ? "mb-1" : "mb-2.5"} flex items-center justify-between gap-2`}>
        <h2 className={`text-xs font-bold uppercase tracking-wide ${accent ? ACCENT[accent].text : "text-muted"}`}>{title}</h2>
        {action}
      </div>
      {sub && <p className="mb-2.5 text-xs text-muted">{sub}</p>}
      {children}
    </section>
  );
}
