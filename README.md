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

> **Showcase branch (`showcase-no-db`): no database needed.** The app keeps all data in memory.
> It starts with sample data, and you can add and edit anything while it runs: changes stay across
> page refreshes. **Stopping the app resets everything** back to the sample data. Don't use it for real customers.
> For the version with a real database, use the `local-database` branch.

Works on **macOS** and **Windows**. Requirements: **Node.js 20+** (with npm) and **Git**. No `.env` file is needed.

```bash
git clone https://github.com/shamikawork-UIUX/CRM-LOCAL_TVC.git   # or, in an existing copy: git fetch
cd CRM-LOCAL_TVC
git checkout showcase-no-db
npm install
npm run dev          # http://localhost:3000/login
```

The first page takes a few seconds while the in-memory database is built. The terminal then prints the logins:

| Who | Email | Password |
|---|---|---|
| Super Admin | `admin@demo.travel` | `changeme123` |
| Consultants | `sara@demo.travel`, `fathimah@demo.travel`, `ravi@demo.travel` | `changeme123` |
| Customer portal (`/portal/login`) | username = the part of a sample customer's email before `@` | `changeme123` |

If port 3000 is busy, Next.js picks the next free one (3001, 3002…); the terminal shows which.

While it runs:
- Emails are printed to the terminal instead of being sent; look for `[email]` lines.
- Uploaded files are kept in memory too. The sample data's documents open as a placeholder PDF.
- To show it on a phone on the same Wi-Fi, use your computer's network address shown in the terminal, e.g. `http://192.168.1.7:3000`.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Start the app in development |
| `npm run build` / `npm start` | Production build and server |
| `npm run check` | Typecheck + lint + tests: run before every commit |
| `npm run typecheck` | TypeScript only |
| `npm run lint` | ESLint and the type-scale check |
| `npm test` | Unit tests, plus database tests (`*.db.test.ts`) that run on the in-memory database |

Database changes: edit `prisma/schema.prisma`, add a migration in `prisma/migrations/`, then run `npx prisma generate`. The in-memory database applies every migration when the app starts.

## Project structure

```
prisma/
  schema.prisma          Database tables
  migrations/            Database changes, in order
  seed.ts                Setup: countries, visa types, checklists, document library
  demo.ts                Sample data (staff, customers, bookings, applications)
scripts/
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
    db.ts showcase.ts   The in-memory database and its start-up data (showcase build)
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
- **Secrets** live in `.env`, which is never committed. (This showcase branch needs no `.env`.)

## Going live

Not from this branch: it keeps everything in memory and has fixed sample logins. To run the CRM for real,
use the `local-database` branch, which stores data in PostgreSQL (local or Neon) and has its own going-live steps.

## More documentation

- [`docs/USER-FLOWS.md`](docs/USER-FLOWS.md): how each module is used, step by step: bookings, applications, documents, portal, alerts, sign-in and access.
