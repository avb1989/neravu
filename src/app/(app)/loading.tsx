/** Shown at once while a screen loads, so a tap always answers right away, like an app. */
export default function Loading() {
  return (
    <div className="animate-pulse space-y-3" aria-busy="true" data-testid="screen-loading">
      <div className="h-7 w-40 rounded-lg bg-line" />
      <div className="h-4 w-64 max-w-full rounded bg-line/70" />
      <div className="h-12 rounded-xl bg-line/60" />
      <div className="grid grid-cols-2 gap-2">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-[4.5rem] rounded-2xl bg-line/60" />
        ))}
      </div>
    </div>
  );
}
