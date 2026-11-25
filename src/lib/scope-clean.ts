/** The saved text and the owner's property ids in, the list to use (or null for all) out. */
export function cleanScope(saved: string | null, ids: string[]): string[] | null {
  let list: unknown = [];
  try {
    list = saved ? JSON.parse(saved) : [];
  } catch {
    list = [];
  }
  const keep = Array.isArray(list) ? ids.filter((id) => (list as unknown[]).includes(id)) : [];
  return keep.length === 0 || keep.length === ids.length ? null : keep;
}
