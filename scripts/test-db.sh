#!/usr/bin/env bash
# Build a local TEST database from schema.prisma and fill it with the demo data.
#
# Use this for a new, empty database (your laptop, a preview). `prisma migrate deploy` cannot build a database from nothing: the old migrations were
# written on top of tables that were first made another way (for example 20261109220000_staff_contact_details changes the Staff table, which is only
# created by 20261110090000_staff). The real database is already past that point, so `migrate deploy` keeps working there; do not edit those files.
#
#   DATABASE_URL=postgresql://user@127.0.0.1:5432/neravu_test bash scripts/test-db.sh
set -euo pipefail
: "${DATABASE_URL:?Set DATABASE_URL to an EMPTY database first}"
cd "$(dirname "$0")/.."
npx prisma db push
# The short codes (O0001-P0001-T000001) are made by the database; these migrations create that part. The first one reports "already exists" after db push: fine.
for m in 20261223090000_owner_property_tenant_codes 20261224090000_short_codes 20261226090000_short_codes_n; do
  psql "$DATABASE_URL" -q -f "prisma/migrations/$m/migration.sql" 2>&1 | grep -v "already exists" || true
done
npx tsx prisma/seed.ts
