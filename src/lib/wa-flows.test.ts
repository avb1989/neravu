import { describe, expect, it } from "vitest";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { WA_CHANGES, WA_FLOWS, WA_GROUPS, WA_INFRA } from "./wa-flows";

// The WhatsApp page lists every WhatsApp message Neravu sends. This test keeps that list honest: a file that sends WhatsApp
// messages must be listed in src/lib/wa-flows.ts, and a listed file must still exist. Added, changed or removed a message?
// Update wa-flows.ts (and add a line to WA_CHANGES).
const SEND = /\b(tellTenant|alertOwner|alertStaff|alertFinanceStaff|tellCaretakers|sendTemplate|sendText|sendButtons|sendImage|sendList|sendRaw)\(/;

function walk(dir: string, out: string[] = []): string[] {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (p.includes("generated")) continue;
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.tsx?$/.test(p) && !/\.test\.tsx?$/.test(p)) out.push(p.replaceAll("\\", "/"));
  }
  return out;
}

describe("WhatsApp flows list", () => {
  const listed = new Set([...WA_FLOWS.flatMap((f) => f.sources), ...WA_INFRA]);

  it("lists every source file that sends WhatsApp messages", () => {
    const missing = walk("src").filter((f) => SEND.test(readFileSync(f, "utf8")) && !listed.has(f));
    expect(missing, "add these files to a flow in src/lib/wa-flows.ts").toEqual([]);
  });
  it("lists only files that still exist", () => {
    expect([...listed].filter((f) => !existsSync(f))).toEqual([]);
  });
  it("describes every flow completely, with a unique id and a known group", () => {
    const ids = new Set<string>();
    for (const f of WA_FLOWS) {
      expect(ids.has(f.id), `duplicate id ${f.id}`).toBe(false);
      ids.add(f.id);
      expect(WA_GROUPS).toContain(f.group);
      for (const k of ["title", "scenario", "trigger", "when", "who", "off", "sample"] as const) expect(f[k].trim().length, `${f.id}.${k}`).toBeGreaterThan(1);
      expect(f.sources.length, `${f.id} has no source`).toBeGreaterThan(0);
    }
  });
  it("keeps the change log newest first", () => {
    const dates = WA_CHANGES.map((c) => c.date);
    expect([...dates].sort().reverse()).toEqual(dates);
  });
});
