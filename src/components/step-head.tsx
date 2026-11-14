/** A numbered step: big number, one bold line, one short line under it. */
export function StepHead({ n, title, sub }: { n: number; title: string; sub?: string }) {
  return (
    <div className="flex items-start gap-3">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-700 text-base font-bold text-white" aria-hidden>{n}</span>
      <div className="min-w-0">
        <p className="text-base font-bold text-brand-900">{title}</p>
        {sub && <p className="text-sm text-muted">{sub}</p>}
      </div>
    </div>
  );
}
