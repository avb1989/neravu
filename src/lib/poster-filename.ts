/**
 * The name a reception poster gets when it is downloaded: "current tenant qr-<PG name>-<owner name>" for the people who already live there,
 * "new tenant qr-<PG name>-<owner name>" for people moving in, and "enquiry qr-<PG name>-<owner name>" for people asking about a bed. Letters of any language are kept; characters a file name cannot hold are dropped.
 */
export type PosterFileKind = "new" | "stay" | "enquiry";

const part = (s: string, max: number) =>
  s
    .replace(/[\u0000-\u001f\u007f\\/:*?"<>|]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max)
    .trim();

export function posterFileName(kind: PosterFileKind, pgName: string, ownerName: string, ext: "pdf" | "png"): string {
  const who = kind === "new" ? "new tenant qr" : kind === "enquiry" ? "enquiry qr" : "current tenant qr";
  return `${who}-${part(pgName, 60) || "PG"}-${part(ownerName, 60) || "owner"}.${ext}`;
}

/**
 * A Content-Disposition header that carries a file name in any language: a plain-letters name for old programs, and the real one (UTF-8) for
 * every browser that understands it.
 */
export function contentDisposition(kind: "attachment" | "inline", filename: string): string {
  const ascii = filename.normalize("NFKD").replace(/[^\x20-\x7e]/g, "").replace(/["\\]/g, "").replace(/\s+/g, " ").trim();
  const dot = filename.lastIndexOf(".");
  const ext = dot > 0 ? filename.slice(dot) : "";
  const fallback = ascii.replace(/^[-.\s]+|[-\s]+(?=\.\w+$)/g, "").length > ext.length + 2 ? ascii : `poster${ext}`;
  const encoded = encodeURIComponent(filename).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return `${kind}; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}
