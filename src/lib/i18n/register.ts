import { dictFor } from "./dict";
import { LANGS } from "./core";

// Server side only: puts each language's texts where the page's server-rendered browser components can read them at once,
// so the HTML the server sends is complete. (In the browser the texts come from the small cached file instead.)
const g = globalThis as { __nvDicts?: Record<string, Record<string, string>> };
if (!g.__nvDicts) {
  g.__nvDicts = {};
  for (const l of LANGS) g.__nvDicts[l.code] = dictFor(l.code);
}
