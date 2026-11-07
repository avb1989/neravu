/**
 * In the browser: turn the first pages of a PDF into one JPEG (base64), so an ID given as a PDF is read as
 * fast as a photo. "locked" for a password-protected PDF; null if this browser cannot open it.
 */
let worker: Worker | null = null;

export async function pdfToJpeg(bytes: ArrayBuffer, maxPages = 2, width = 1400): Promise<string | "locked" | null> {
  try {
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    if (!worker) {
      worker = new Worker(new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url), { type: "module" });
      pdfjs.GlobalWorkerOptions.workerPort = worker;
    }
    let doc;
    try {
      // pdf.js takes ownership of the bytes it is given: hand it a copy.
      doc = await pdfjs.getDocument({ data: new Uint8Array(bytes.slice(0)) }).promise;
    } catch (e) {
      return (e as { name?: string })?.name === "PasswordException" ? "locked" : null;
    }
    const pages = [];
    for (let i = 1; i <= Math.min(maxPages, doc.numPages); i++) {
      const page = await doc.getPage(i);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: width / base.width });
      const c = document.createElement("canvas");
      c.width = Math.round(viewport.width);
      c.height = Math.round(viewport.height);
      const ctx = c.getContext("2d");
      if (!ctx) return null;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, c.width, c.height);
      await page.render({ canvas: c, canvasContext: ctx, viewport }).promise;
      pages.push(c);
    }
    await doc.cleanup?.();
    if (!pages.length) return null;
    // Front and back are often two pages: put them one below the other.
    const out = document.createElement("canvas");
    out.width = Math.max(...pages.map((p) => p.width));
    out.height = pages.reduce((h, p) => h + p.height, 0);
    const octx = out.getContext("2d");
    if (!octx) return null;
    octx.fillStyle = "#fff";
    octx.fillRect(0, 0, out.width, out.height);
    let y = 0;
    for (const p of pages) {
      octx.drawImage(p, 0, y);
      y += p.height;
    }
    const url = out.toDataURL("image/jpeg", 0.85);
    return url.startsWith("data:image/jpeg") ? url.slice(url.indexOf(",") + 1) : null;
  } catch {
    return null;
  }
}
