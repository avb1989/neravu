import { useId } from "react";

export function LogoMark({ className = "h-8 w-8" }: { className?: string }) {
  // A roofline sheltering three beds: Neravu's mark, on an emerald tile.
  // Each copy needs its own gradient id: when one copy sits in a hidden part of the page (the desktop sidebar on a phone),
  // every other copy that points at the same id loses its background.
  const gid = `nv-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#0f4a40" />
          <stop offset="1" stopColor="#06201c" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill={`url(#${gid})`} />
      <path d="M7 15.5 16 8l9 7.5" fill="none" stroke="#ffaa33" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="8.5" y="18.5" width="4" height="6" rx="1.4" fill="#fff" />
      <rect x="14" y="18.5" width="4" height="6" rx="1.4" fill="#fff" />
      <rect x="19.5" y="18.5" width="4" height="6" rx="1.4" fill="#fff" opacity=".55" />
    </svg>
  );
}

export function Logo({ light = false }: { light?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2">
      <LogoMark />
      <span
        className={`text-lg font-bold tracking-tight ${light ? "text-white" : "text-brand-900"}`}
      >
        neravu
      </span>
    </span>
  );
}
