# TVC Visa Management

A visa CRM for a travel agency. It takes a customer from the first consultation request to a visa decision:

**Booking → Consultation → Visa application → Documents → Submitted → Decision → Handed over**

Staff work in the office app. Customers follow their application and upload documents in their own portal.

---

## Contents
- [Who uses it](#who-uses-it)
- [Modules](#modules)
- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [Commands](#commands)
- [Project structure](#project-structure)
- [Security and data protection](#security-and-data-protection)
- [Going live](#going-live)
- [More documentation](#more-documentation)

---

## Who uses it

| Who | Signs in at | What they see |
|---|---|---|
| **Super Admin** | `/login` (email + password) | Everything: bookings, applications, customers, staff, permissions, reports, settings |
| **Visa Consultant** | `/login` (same page) | Their own bookings, customers and applications, unless given wider access |
| **Read-only staff** | `/login` | Can look, can't change anything |
| **Customer** | A one-time secure link sent by staff, then `/portal/login` (username + password) | Only their own visa application |
| **Public** | `/book` | A consultation request form |

Staff accounts are created by a Super Admin. Customers can't sign themselves up; staff create their profile when an application starts.

## Modules

| Module | What it does |
|---|---|
| **Dashboard** | Today's work: unassigned bookings, documents to review, delayed applications, follow-ups, staff workload |
| **Bookings** | Requests from the website or added by staff. Assign a consultant, send meeting details, record the outcome and payment, or save for follow-up. Date and time slot picker. |
| **Calendar & availability** | Consultations by day and week, staff working hours, leave and time off |
| **Visa applications** | A 3-step wizard (customer details with **passport scan**, portal login, visa type and checklist), document review (approve or return with a note), status updates the customer can see, timeline |
| **Customers** | Profiles with passport details, every application, portal access, one-time sign-in links (WhatsApp, Email, Copy) |
| **Staff accounts** | Add staff with a generated temporary password (they must change it at first sign-in), share the login details, reset, suspend |
| **Permissions** | Role presets (Visa consultant, Read only, saved roles), per-feature switches, own-records or all-records scope |
| **Reports** | Bookings, conversions and outcomes by period, CSV export |
| **Activity logs** | Every change: who, what and when |
| **Settings** | Document library, checklists per country and visa type, countries, reminder timing |
| **Customer portal** | Next step, document upload (phone photos are fine), progress, help, contact with the consultant |

Across the whole app:
- **Alerts:** a bell with Important and All tabs. Super Admins hear about everything; consultants hear about their own records.
- **Live updates:** pages refresh every 20 seconds, with a manual refresh button.
- **Guided tour:** runs on first sign-in for staff and customers.
- **Data validation:** the same rules in the browser and on the server. See `src/lib/validate.ts`.

## Tech stack

- **Next.js 15** (App Router, Server Actions), **React 19**, **TypeScript**
- **Tailwind CSS v4**, with a fixed type scale enforced by `npm run lint`
- **Prisma 6** + **PostgreSQL**
- **Auth.js (next-auth v5)**: credentials sign-in, JWT sessions
- **Tesseract.js**: passport (MRZ) scanning runs in the browser, so no passport image leaves the device for OCR
- **Resend** for email, **S3 / Cloudflare R2** for documents (both optional in development)
- **Vitest** for tests

## Getting started

Works on **macOS** and **Windows**. Requirements: **Node.js 20+** (with npm) and **Git**.

### 1. Choose a database

| Option | What you need | Template |
|---|---|---|
| **Local PostgreSQL** (works offline) | PostgreSQL 15+ installed and running on this computer | `.env.local.example` |
| **Neon** (cloud PostgreSQL) | A free Neon project at neon.tech | `.env.neon.example` |

Installing PostgreSQL locally:
- **Windows:** download the installer from postgresql.org/download/windows and run it. Keep port **5432**,
  remember the password you set for the `postgres` user. It starts automatically with Windows.
- **macOS:** `brew install postgresql@18 && brew services start postgresql@18`, or install Postgres.app.

You don't need to create the database yourself: step 4 creates it.

### 2. Install

```bash
git clone https://github.com/shamikawork-UIUX/CRM-LOCAL_TVC.git
cd CRM-LOCAL_TVC
npm install          # also downloads the passport-scanning engine into public/ocr
```

### 3. Settings: create `.env` from the template you chose

```bash
# macOS                                  # Windows (Command Prompt or PowerShell)
cp .env.local.example .env               copy .env.local.example .env
# or, for Neon:
cp .env.neon.example .env                copy .env.neon.example .env
```

Open `.env` and fill in at least:
- `DATABASE_URL`: see the comments in the file (Windows: `postgres` + your password; macOS: your username; Neon: the direct connection string).
- `AUTH_SECRET` and `CRON_SECRET`: random strings. Generate one with
  `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`

### 4. Create the tables, starting data and your login

```bash
npm run db:migrate   # creates the database if it doesn't exist, then the tables
npm run db:seed      # countries, visa types and document checklists
npm run admin:create -- --email you@company.com --name "Your Name"   # prints your password once
```

### 5. Run

```bash
npm run dev          # http://localhost:3000 → staff sign in at /login
```

If port 3000 is busy, Next.js picks the next free one (3001, 3002…); the terminal shows which.

During development:
- Emails are printed to the terminal instead of being sent; look for `[email]` lines.
- Uploads are saved to `./uploads`.
- To reach the app from a phone on the same Wi-Fi, use your computer's network address, e.g. `http://192.168.1.7:3000`.

Sample data for testing on a **local** database: `npm run db:demo`. It adds demo staff (password `changeme123`), bookings and applications, and refuses to run against a non-local database such as Neon.

### Troubleshooting

- **`P1000: Authentication failed`**: wrong user or password in `DATABASE_URL`. Special characters in the password must be URL-encoded (`@` → `%40`, `#` → `%23`).
- **`P1001: Can't reach database server`**: PostgreSQL isn't running. Windows: Services → start `postgresql-x64-…`. macOS: `brew services start postgresql@18`. Neon: check the host and `?sslmode=require`.
- **`Environment variable not found: DATABASE_URL`**: the file must be named exactly `.env` (Windows Explorer may hide the extension and save it as `.env.txt`).

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Start the app in development |
| `npm run build` / `npm start` | Production build and server |
| `npm run check` | Typecheck + lint + tests: run before every commit |
| `npm run typecheck` | TypeScript only |
| `npm run lint` | ESLint and the type-scale check |
| `npm test` | Unit tests, plus database tests (`*.db.test.ts`) that run only against a **local** `TEST_DATABASE_URL` and clean up after themselves |
| `npm run db:migrate` | Apply database migrations |
| `npm run db:seed` | One-time setup: countries, visa types, checklists, document library. No logins, no sample data |
| `npm run db:demo` | Sample data, local testing only |
| `npm run db:test:setup` | Prepare the local test database named in `TEST_DATABASE_URL` (once) |
| `npm run admin:create -- --email … --name …` | Create or reset a Super Admin |

Database changes: edit `prisma/schema.prisma`, add a migration in `prisma/migrations/`, then run `npm run db:migrate` and `npx prisma generate`.

## Project structure

```
prisma/
  schema.prisma          Database tables
  migrations/            Database changes, in order
  seed.ts                Setup: countries, visa types, checklists, document library (no logins)
  demo.ts                Sample data for local testing only (refuses a non-local database)
scripts/
  create-admin.ts        Create or reset a Super Admin
  copy-ocr-assets.mjs    Puts the passport-scanning engine in public/ocr (runs on npm install)
  check-type.mjs         Lint rule: only the agreed text sizes
docs/
  USER-FLOWS.md          Step-by-step flows for every module
src/
  app/
    (staff)/             The office app (signed-in staff)
      dashboard/ bookings/ calendar/ applications/ customers/
      staff/ permissions/ reports/ activity/ settings/ search/
      layout.tsx shell.tsx  Sidebar, top bar, alerts bell, refresh, tour
    portal/              Customer portal (login, one-time link, password, application pages)
    book/                Public consultation request form
    login/               Staff sign-in (one page for every staff role)
    account/ invite/     Password change, staff invitations
    api/                 Auth, file upload and download, reports CSV, staff photos, daily job
  components/            Shared UI: dialogs, menus, wizard, slot picker, phone and checked inputs,
    portal/              tour, passport scan, uploads, timeline; portal-only parts
  lib/                   Business rules and helpers (tests sit next to the code as *.test.ts)
    permissions.ts access.ts   Who can do what, and which records they see
    validate.ts read.ts phone.ts   Data validation: browser and server
    alerts.ts notify.ts activity.ts   Activity log and alerts
    convert.ts wizard-data.ts status-flow.ts rules.ts daily.ts   Applications, stages, reminders
    customer-link.ts login-guard.ts tokens.ts passwords.ts   Sign-in security
    storage.ts file-names.ts documents.ts doc-catalog.ts   Documents and files
    mrz.ts passport-scan.ts   Passport reading
  auth.ts                Sign-in providers (staff, customer, customer link)
public/icons/            Interface icons
```

## Security and data protection

- **Passwords** are stored only as bcrypt hashes. Nobody, including Super Admins, can read them.
- **Staff** get a temporary password and must choose their own at first sign-in.
- **Customer sign-in links** are stored hashed, work once, expire after 24 hours, and a new link cancels the old one.
- **Brute force:** 5 wrong passwords in 15 minutes pause that account for 15 minutes.
- **Access:** every page and action checks the person's role and permissions. Consultants only see their own records unless given wider access.
- **Validation:** every field is checked in the browser and again on the server (`src/lib/validate.ts`, `src/lib/read.ts`).
- **Files:** uploads are type- and size-checked, stored privately, and served only to people allowed to see them. Every view is logged.
- **Secrets** live in `.env`, which is never committed. Use `.env.local.example` or `.env.neon.example` as the template.

## Going live

The app runs on any PostgreSQL server: one on your own computer or office server, or Neon (see `.env.neon.example`).

1. Set every value from `.env.neon.example` in your host's environment, using a fresh `AUTH_SECRET` and `CRON_SECRET`.
   `DATABASE_URL` points at your PostgreSQL server. Off Vercel, keep `AUTH_TRUST_HOST=true` and run `npm run build && npm start`.
2. Use **https**. Copy buttons and secure cookies need it.
3. Set up email (`RESEND_API_KEY`, `EMAIL_FROM`) and storage (`S3_*`). Without storage, uploads are written to the server's disk.
4. With `DATABASE_URL` pointing at that server, run `npm run db:migrate`, `npm run db:seed` and `npm run admin:create -- --email … --name …`.
   `npm run build` also runs `prisma generate`, so Vercel always builds with an up-to-date database client.
   On Vercel, document storage (`S3_*`) is **required**. Without it, uploads stop with a clear message rather than disappearing.
5. Schedule `GET /api/cron/daily` once a day with `Authorization: Bearer $CRON_SECRET`. `vercel.json` does this on Vercel.
6. Check the seeded document checklists against current embassy and VFS requirements in **Settings → Checklists**.

## More documentation

- [`docs/USER-FLOWS.md`](docs/USER-FLOWS.md): how each module is used, step by step: bookings, applications, documents, portal, alerts, sign-in and access.
