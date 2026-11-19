# Neravu: notes for Claude

- Product knowledge: read `docs/PERSONAS.md` (user personas, permissions, design principles) before product, UX, permission, notification or onboarding changes.
- Core rules from it: one account with several roles; mobile first for staff; local languages (en/kn/te/hi); minimal typing (photo, voice, defaults); answer first, detail second; strong audit trail; privacy by default; payment states are submitted, under verification, confirmed.
- Fixers, technicians and vendors never use the portal: WhatsApp only. The caretaker or manager is the bridge between fixer and tenant and does everything in the portal.
- WhatsApp messages: every message Neravu sends or answers is listed in `src/lib/wa-flows.ts`, which the owner sees on the WhatsApp page (scenario, trigger, when, who gets it). When you add, change or remove a WhatsApp message, update that list and add a line to `WA_CHANGES`. A test fails if a file that sends WhatsApp messages is not listed.
