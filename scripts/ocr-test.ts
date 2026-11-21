/**
 * How well does cheap OCR read our tenants' payment screenshots?
 *
 *   1. Put screenshots in a folder, e.g. ocr-samples/ (jpg or png), 15 to 30 of them, from GPay, PhonePe, Paytm, bank apps.
 *   2. Next to them write expected.json:
 *        [{ "file": "arjun-gpay.jpg", "amount": 7000, "utr": "402188301127", "payee": "banyannest@okhdfcbank" }, ...]
 *      ("payee" is optional.)
 *   3. Run:  GOOGLE_VISION_KEY=... npx tsx scripts/ocr-test.ts ocr-samples
 *
 * Each picture goes to Google Cloud Vision once; the text is saved as <name>.ocr.txt so a re-run costs nothing.
 * A picture whose <name>.ocr.txt already exists is not sent at all, so the key is not needed for those.
 * The screenshots hold real names and numbers: keep the folder out of git (it is in .gitignore).
 *
 * What to look at in the result:
 *   - "right" = amount and UTR both match what you wrote down.
 *   - "confident and wrong" must be 0. That is a picture OCR was sure about and got wrong: it would be accepted without the AI.
 *   - "confident" is the share that would skip the AI. The higher the better.
 */
import { readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, extname, basename } from "node:path";
import { readFromOcrText } from "../src/lib/pay-ocr";

type Expected = { file: string; amount: number; utr: string; payee?: string };

const dir = process.argv[2];
if (!dir) {
  console.error("Usage: npx tsx scripts/ocr-test.ts <folder with screenshots and expected.json>");
  process.exit(1);
}
const expected: Expected[] = JSON.parse(readFileSync(join(dir, "expected.json"), "utf8"));
const key = process.env.GOOGLE_VISION_KEY;

async function ocr(file: string): Promise<string> {
  const cache = join(dir, `${basename(file, extname(file))}.ocr.txt`);
  if (existsSync(cache)) return readFileSync(cache, "utf8");
  if (!key) throw new Error("GOOGLE_VISION_KEY is not set and there is no saved text for this picture");
  const res = await fetch(`https://vision.googleapis.com/v1/images:annotate?key=${key}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ requests: [{ image: { content: readFileSync(join(dir, file)).toString("base64") }, features: [{ type: "DOCUMENT_TEXT_DETECTION" }] }] }),
  });
  if (!res.ok) throw new Error(`Google Vision ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const json = (await res.json()) as { responses?: { fullTextAnnotation?: { text?: string }; error?: { message?: string } }[] };
  const r = json.responses?.[0];
  if (r?.error) throw new Error(r.error.message ?? "Google Vision error");
  const text = r?.fullTextAnnotation?.text ?? "";
  writeFileSync(cache, text);
  return text;
}

async function main() {
  const rows: string[] = [];
  let right = 0, confident = 0, confidentWrong = 0, payeeSeen = 0, payeeChecked = 0, failed = 0;
  for (const e of expected) {
    try {
      const { read, confident: sure } = readFromOcrText(await ocr(e.file));
      const amountOk = read.amount === e.amount;
      const utrOk = read.utr === e.utr;
      const ok = amountOk && utrOk;
      if (ok) right++;
      if (sure) confident++;
      if (sure && !ok) confidentWrong++;
      if (e.payee) { payeeChecked++; if (read.payeeUpis.some((p) => p === e.payee!.toLowerCase())) payeeSeen++; }
      rows.push(`${ok ? "OK   " : "WRONG"} ${sure ? "sure  " : "unsure"} ${e.file.padEnd(28)} amount ${amountOk ? "ok" : `${read.amount ?? "none"} (want ${e.amount})`}, utr ${utrOk ? "ok" : `${read.utr ?? "none"} (want ${e.utr})`}, ${read.app ?? "app?"}`);
    } catch (err) {
      failed++;
      rows.push(`ERROR ${e.file}: ${(err as Error).message}`);
    }
  }
  const n = expected.length;
  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "n/a");
  console.log(rows.join("\n"));
  console.log(`\n${n} pictures. right ${right} (${pct(right, n)}), confident ${confident} (${pct(confident, n)}), confident and wrong ${confidentWrong}, failed to run ${failed}`);
  if (payeeChecked) console.log(`payee UPI id found: ${payeeSeen} of ${payeeChecked} (${pct(payeeSeen, payeeChecked)})`);
  console.log(confidentWrong === 0 && right / n >= 0.85 ? "VERDICT: worth building (85% or more right, none confident and wrong)." : "VERDICT: not yet. See the WRONG lines and improve the reader first.");
}
main();
