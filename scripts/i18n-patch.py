#!/usr/bin/env python3
"""Apply a plain-language rewrite to message keys.

  python3 scripts/i18n-patch.py show <part>            print key | english (| other languages with --all)
  python3 scripts/i18n-patch.py apply <patch.json>     patch.json = { "key": {"en": "...", "kn": "...", "te": "...", "hi": "..."} }

A key is found in whichever src/lib/i18n/parts/*.ts holds it. {placeholders} must be identical in all four languages.
"""
import json, re, sys, glob, os

PARTS = sorted(glob.glob(os.path.join(os.path.dirname(__file__), "..", "src/lib/i18n/parts/*.ts")))
VARS = lambda s: sorted(re.findall(r"\{\w+\}", s))

def read_entries(path):
    s = open(path, encoding="utf8").read()
    # an entry starts at "  key: {" and ends at the first "}," at the same indent
    out = {}
    for m in re.finditer(r"^  ([A-Za-z0-9_]+): \{(.*?)\},?\s*$|^  ([A-Za-z0-9_]+): \{\n(.*?)\n  \},?\s*$", s, re.M | re.S):
        key = m.group(1) or m.group(3); body = m.group(2) if m.group(1) else m.group(4)
        vals = {}
        for lm in re.finditer(r'\b(en|kn|te|hi): ("(?:[^"\\]|\\.)*"|`(?:[^`\\]|\\.)*`)', body):
            vals[lm.group(1)] = json.loads(lm.group(2)) if lm.group(2).startswith('"') else lm.group(2)[1:-1]
        out[key] = (m.start(), m.end(), vals)
    return s, out

def show(name, all_langs=False):
    path = next(p for p in PARTS if os.path.basename(p) == name + ".ts")
    _, ents = read_entries(path)
    for k, (_, _, v) in ents.items():
        print(f"{k} | {v.get('en','')}")
        if all_langs:
            for l in ("kn", "te", "hi"): print(f"    {l}: {v.get(l,'')}")

def apply(patch_file):
    patch = json.load(open(patch_file, encoding="utf8"))
    done, missing = 0, []
    for path in PARTS:
        s, ents = read_entries(path)
        edits = []
        for k, vals in patch.items():
            if k not in ents: continue
            for l in ("en", "kn", "te", "hi"):
                assert l in vals and vals[l].strip(), f"{k}: {l} missing"
            ref = VARS(vals["en"])
            for l in ("kn", "te", "hi"):
                assert VARS(vals[l]) == ref, f"{k}: {{placeholders}} differ in {l}: {VARS(vals[l])} vs {ref}"
            a, b, _ = ents[k]
            trailing = "," if s[a:b].rstrip().endswith(",") else ","
            line = "  %s: { en: %s, kn: %s, te: %s, hi: %s }," % (k, *(json.dumps(vals[l], ensure_ascii=False) for l in ("en", "kn", "te", "hi")))
            edits.append((a, b, line)); done += 1
        for a, b, line in sorted(edits, reverse=True):
            s = s[:a] + line + s[b:]
        if edits: open(path, "w", encoding="utf8").write(s)
    found = {k for p in PARTS for k in read_entries(p)[1]}
    missing = [k for k in patch if k not in found]
    print(f"applied {done} of {len(patch)}" + (f"; NOT FOUND: {missing}" if missing else ""))

if __name__ == "__main__":
    if sys.argv[1] == "show": show(sys.argv[2], "--all" in sys.argv)
    else: apply(sys.argv[2])
