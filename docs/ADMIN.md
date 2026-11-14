# Admin panel (/admin)

Founder-only oversight of every owner on the portal. Separate from owner and caretaker sign-in: its own cookie (`neravu_admin`, path `/admin`), its own JWT kind, 8-hour session.

## What it shows
- Overview: owners, activity, setup funnel (signed up -> property -> tenants -> UPI id -> payment -> expense -> reminder), stages, latest sign-ups.
- Owners: search, stage filter, CSV download. Owner page: numbers, setup checklist, private notes (stage, onboarded by, note), pause/resume, temporary password.
- Health: database, stuck migrations, which server settings are present (yes/no only, never values), latest activity.
- Log: every admin action (sign-ins, failed sign-ins, edits, pause, resets, exports).

## Privacy
Account level only. No tenant names, phones, ID photos or payment details are shown.

## Credentials
Starting user `ajinkya`; the password is stored only as a bcrypt hash in `src/lib/admin-auth.ts`. To change it without code: set `ADMIN_PASSWORD_HASH` (and optionally `ADMIN_USER`) in Vercel. Make a hash with
`node -e "console.log(require('bcryptjs').hashSync(process.argv[1],12))" 'new password'`.
There is no forgot-password flow by design: ask the developer to change it.

Wrong passwords are limited to 5 per 15 minutes per IP (30 overall). The limit is kept in memory, so on serverless it is per instance: use a long password.

## Pausing and passwords
Pause blocks the owner and their caretakers from signing in and ends open sessions. "Temporary password" shows a new password once; the owner's old sessions end.
