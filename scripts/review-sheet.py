#!/usr/bin/env python3
"""Make a review sheet (CSV) for a native reader of Kannada, Telugu or Hindi.

  python3 scripts/review-sheet.py <out-dir>

One file per language, most-seen screens first. The reader fills "OK?" (Y or N) and, when N, "Better wording".
Bring the filled sheets back as CSV and apply them with scripts/i18n-patch.py.
"""
import csv, glob, os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
import importlib.util
spec = importlib.util.spec_from_file_location("patch", os.path.join(os.path.dirname(__file__), "i18n-patch.py"))
patch = importlib.util.module_from_spec(spec); spec.loader.exec_module(patch)

# (part file, what the reader will recognise it as), in the order people meet them
ORDER = [
    ("nav", "Menus and bottom bar"), ("common", "Buttons and common words"), ("home", "Home"),
    ("tasks", "Today list"), ("payments", "Payments"), ("paymodes", "Paying and receipts"),
    ("tenants", "Tenants"), ("tenantforms", "Add tenant and forms"), ("mypg", "Tenant's My PG page"),
    ("join", "Tenant joining form"), ("notifications", "Bell and alerts"), ("wabot", "WhatsApp replies"),
    ("wanotes", "Notes about WhatsApp messages"),
]
LANGS = {"kn": "Kannada", "te": "Telugu", "hi": "Hindi"}

def main(out):
    os.makedirs(out, exist_ok=True)
    rows = []
    for part, label in ORDER:
        path = next(p for p in patch.PARTS if os.path.basename(p) == part + ".ts")
        for key, (_, _, v) in patch.read_entries(path)[1].items():
            rows.append((label, key, v))
    for code, name in LANGS.items():
        f = os.path.join(out, f"neravu-review-{name.lower()}.csv")
        with open(f, "w", encoding="utf-8-sig", newline="") as fh:
            w = csv.writer(fh)
            w.writerow(["Screen", "Key (leave)", "English", f"{name} now", "OK? (Y or N)", "Better wording (only if N)"])
            for label, key, v in rows:
                w.writerow([label, key, v.get("en", ""), v.get(code, ""), "", ""])
        print(f, len(rows), "rows")

main(sys.argv[1])
