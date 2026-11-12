export function LogoMark({ className = "h-8 w-8" }: { className?: string }) {
  // A white home with an arched doorway and a marigold sun, on a teal tile: shelter and help ("neravu" means help).
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="nv-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#0f8f7e" />
          <stop offset="1" stopColor="#0a5c66" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill="url(#nv-g)" />
      <path d="M32 12.5 49.5 27v20.5a4.5 4.5 0 0 1-4.5 4.5h-27A4.5 4.5 0 0 1 14 47.5V27z" fill="#fff" stroke="#fff" strokeWidth="3" strokeLinejoin="round" />
      <path d="M26 54V41a6 6 0 0 1 12 0v13z" fill="#0b6f6f" />
      <circle cx="32" cy="29" r="3.4" fill="#ffaa33" />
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
