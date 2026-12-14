# Jeeran · جيران

Building accounts, clear to everyone. A bilingual (Arabic / English) web app for
running a residential building's maintenance fund: dues, payments, expenses and
the real balance.

- Feature spec: https://claude.ai/artifact/QzYvtbFKjkHny4mntQG9Re
- Design canvas (UI source of truth): https://claude.ai/artifact/JZ4e6Kwz4DTNTeUaqNjGf5

## Stack

Next.js 16 (App Router) · Tailwind CSS 4 · Supabase (Postgres + Google sign-in) · Vercel.

All tables live in their own `jeeran` schema, so the Supabase project can be
shared with other apps. The app talks to Postgres only from the server
(`src/lib/db.ts`); the schema is not exposed through the Supabase API, the API
roles have no rights on it, and row level security is on for every table with
no policies (denied by default). No service-role key is used.

## What is in milestone 1

- Brand, fonts (IBM Plex Sans / IBM Plex Sans Arabic, Almarai and Unbounded for the logo), RTL Arabic and LTR English with a switcher on every screen.
- Database schema (`supabase/migrations`).
- Import of the building's yearly expense workbook, 2022 to 2026 (`scripts/import`). Every year is checked against the totals the sheet shows.
- Super admin sign-in with Google (only the emails in `SUPER_ADMIN_EMAILS`).
- Screens: Home (balance, month view, unpaid dues, flats behind), Flats grid, Flat details (people, payment history), read-only Payments and Expenses lists, More (buildings, language, sign out).

Next milestones: record payments and expenses and set up fees (2); owner and
tenant access codes, their views and the InstaPay "I've paid" flow (3);
renovation projects, reports and WhatsApp reminders (4).

## How dues work

`src/lib/ledger.ts` holds the rules, with tests: dues accrue monthly and are due
on the 1st; a quarterly rate is split into monthly shares; a flat owes a month if
its status on the 1st is a paying status (or it has an "always" override);
payments settle the oldest month first and anything extra is the flat's credit.
The building tracks dues from `buildings.dues_start` (Jan 2026 for Zayed);
earlier years are shown as history.

## Run locally

```bash
npm install
cp .env.example .env.local   # fill in DATABASE_URL, or use DEV_ADMIN_BYPASS=1 with a local Postgres
for f in supabase/migrations/*.sql; do psql "$DATABASE_URL" -f "$f"; done
npm run import:sheet -- /path/to/workbook.xlsx
npm run dev
```

The workbook contains residents' names and phone numbers: keep it out of the
repository (`*.xlsx` is ignored).

## Checks

```bash
npm test          # ledger rules
npm run typecheck
npm run lint
```
