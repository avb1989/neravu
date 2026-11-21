// A server action that cannot reach the server (weak or dropped connection) throws in the browser. Without this the whole screen
// turns into an error page and what the person typed is lost. With it they get a plain message and can press the button again.
export function isRedirectLike(e: unknown): boolean {
  const digest = (e as { digest?: unknown } | null)?.digest;
  return typeof digest === "string" && digest.startsWith("NEXT_");
}

export async function guarded<T>(run: () => Promise<T>, onFail: () => T): Promise<T> {
  try {
    return await run();
  } catch (e) {
    if (isRedirectLike(e)) throw e;
    return onFail();
  }
}
