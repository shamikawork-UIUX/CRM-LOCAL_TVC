# TVC Visa Management: user flows by module

How each module works today, who uses it, and what's left to decide. Checked end to end on 9 Dec 2026.

Roles:
- **Super Admin**: everything.
- **Visa consultant**: their own bookings and applications ("Own records").
- **Read-only**: can look, can't change anything.
- **Customer**: the website portal only.

The main journey:

```
Website booking → Assign consultant → Consultation (attended) → Start visa application
  → Customer uploads documents → Staff review (approve / return) → Submitted → Processing
  → Approved / Rejected → Handed over
```

---

## 1. Public booking (`/book`)
**Who:** anyone. No sign-in.
1. Fill in name and phone (both required), plus optional email, destination, travel date, preferred time and notes.
2. Press **Request consultation**. They see a thank-you message, and get an email if an address was given and email is set up.
3. Every Super Admin gets a notification: "New website booking … needs a Visa Consultant".

**Rules:**
- Dates in the past are ignored.
- A hidden field catches spam bots.

**Open points:**
- No country code helper on the phone field.
- No way to pick from available consultation slots.

## 2. Bookings (`/bookings`)
**Who:** Super Admin sees all. A consultant sees bookings assigned to them.
1. **Assign Visa Consultant**: the list is checked against working hours, appointments, time off and workload. The consultant is notified.
2. **Send meeting details**, then hold the consultation.
3. **Mark attended** or **No-show**.
4. After attended, choose one:
   - **Start visa application**: opens the 3-step wizard (see 3).
   - **Not going ahead**: record a reason, an optional follow-up date and marketing consent.
5. Follow-ups show on the booking with a coloured due date. **Log follow-up** or start the application later.

Each booking page shows one **Next step** banner, so there's always a single obvious action.

**Rules:**
- Payment details are Super Admin only.
- Cancelling asks for confirmation.
- Cancelled bookings leave the calendar.

**Open points:** no reminder to the customer before their consultation.

## 3. Visa applications (`/applications`)
**Who:** Super Admin sees all. A consultant sees their own. Read-only can view.

**Create:** use the wizard from a booking or from **New application**.
1. **Details**: name, phone, passport (can be scanned), photo.
2. **Login**: customer username and a generated temporary password. Optionally email it, and require a password change at first sign-in.
3. **Visa application**: pick the country and visa type. The checklist is filled in from Settings; untick or add documents.

If something is wrong (for example a taken username), the wizard jumps back to that step and keeps everything typed.

**Documents tab:**
- Each document is: waiting for customer → uploaded → **Approve** (with Undo) or **Return to customer** (with a reason).
- Other actions: upload on the customer's behalf, send a reminder, mark not needed, reopen.
- Files are named "APP-1234 - Document name".

**Status:** use **Update status**. It only offers valid next steps:
- Collecting documents → Submitted → Processing → Approved or Rejected → Handed over.
- **On hold** is possible at any point and can be resumed.

The optional customer message shows on the customer's Progress page and is emailed when email is set up.

**Open points:**
- "Submitted" is allowed while documents are still outstanding. Should there be a warning?
- "Customer does it" tasks count as done straight away. Staff can't confirm them.

## 4. Customers (`/customers`)
**Who:** Super Admin sees all. A consultant sees customers with a booking or application assigned to them. Read-only sees details greyed out.
1. Customers are created by the wizard, or from a booking.
2. The customer page has contact and passport details, applications, documents and a timeline.
3. **Sign-in link**: a one-time link to share by WhatsApp or Copy.
4. **Create portal login** or **Reset portal password**: the password is pre-filled with a generated one.

**Rules:** a passport expiring within 6 months shows a warning.

**Open points:**
- No merge for duplicate customers.
- No delete. Both need a decision on what happens to their history.

## 5. Customer portal (`/portal`)
**Who:** customers.
1. Sign in with a username and password, or with a one-time link from staff.
2. The first sign-in forces a password change.
3. **Dashboard**: the next step, document progress, their consultant's details (WhatsApp, Call, Email) and recent activity.
4. **Documents**:
   - **To do**: upload, with "Also bring the original" where needed.
   - **Submitted**: being checked or accepted.
   - **Your tasks**: things they do themselves, plus originals to bring.
5. **Progress**: the visa steps and the consultant's latest message.
6. **Help**.

**Rules:**
- A customer can't open another customer's application.
- On phones there's a bottom tab bar.

**Open points:** their task ticks are saved only on their own device.

## 6. Calendar & availability (`/calendar`)
**Who:** all staff. Only Super Admin can add time off for others.
1. Shows consultations and time off.
2. **Add unavailable period**: leave, personal or other, all day or set times. Errors show inline.
3. Admins are told about any bookings that clash and need reassigning.

**Open points:** no repeating time off (e.g. every Friday afternoon).

## 7. Staff accounts (`/staff`, Super Admin)
1. **Add staff member** (one form):
   - Photo (optional), name, email, contact number, role and working hours.
   - A generated password, ready to send with Copy, WhatsApp or Email.
2. The first sign-in forces a password change.
3. Each person's ⋯ menu: Edit profile, Reset password, Permissions, Make or Remove Super Admin, Suspend or Reactivate.
4. **Suspend** signs them out on their next click. Their open work shows on the dashboard for reassigning.

**Rules:** you can't suspend yourself or the last Super Admin.

## 8. Permissions (`/permissions`, Super Admin)
- Choose a role: Visa consultant, Read-only, Super Admin, a saved role, or custom switches.
- Choose a scope: **All records** or **Own records**.
- Permission groups: Dashboard, Bookings, Customers, Visa applications, Documents, Reports and Settings.
- Buttons a person can't use are hidden, and the server blocks them too.

## 9. Settings
- **Checklists**: one list per country visa type.
  - **Add documents** from the library, or create one there.
  - Switch each document between Required and Optional; Edit or Remove.
  - Changes affect new applications only.
- **Document library**: create a document once.
  - Set its type and instructions.
  - Choose how it's handled: **Upload**, **Upload + bring original** or **Customer does it**.
  - Choose whether it's reused on the customer's next application.
  - **Add to checklists…** adds it to many countries at once.
- **Countries**: details, process type, processing days and visa types. Each has an **Edit checklist** link.
- **Reminders**: first reminder, how often, maximum count, document due days, and the organisation name.

## 10. Reports, Activity logs, Search, Notifications
- **Reports**: bookings, conversion and applications by period. CSV export needs the Export permission.
- **Activity logs** (Super Admin): every change, by whom and when. Can be exported.
- **Search** (top bar): bookings, customers and applications, limited to what the person may see.
- **Notifications** (bell):
  - A booking or application is assigned to you.
  - A customer uploaded a document.
  - A new website booking arrived (Super Admin).

---

## Before going live
- [ ] **Email:** add `RESEND_API_KEY` to `.env`. Until then nothing is emailed, and the app says so.
- [ ] **Staff phone numbers:** add them, so the portal's WhatsApp and Call buttons work.
- [ ] **`.env` line 1:** fix the typo `reDATABASE_URL=`.
- [ ] **Daily job:** schedule `/api/cron/daily` with `Authorization: Bearer $CRON_SECRET` (reminders and follow-ups).
- [ ] **Hosting:** host on a real domain and set `APP_URL`, so links in messages work outside your Wi-Fi.

## Alerts, live updates and the guided tour

**Who is alerted.** Every action logged in the system creates an alert for all active Super Admins, plus the consultant who owns the record (their booking, application or customer), and never for the person who did it. Opening a file is never alerted.

**Important vs. info.** Important (red dot, red "Important" tag, red badge): new bookings, new customers, bookings converted, cancellations, "not going ahead", customer uploads, status changes, visa decisions, delays, assignments, payments, staff added, suspended or permission changes. Everything else is info. The bell has **All / Important** tabs; opening an alert marks it read.

**Live data.** Staff pages refresh by themselves every 20 seconds and when you return to the tab, but never while you're typing or have a dialog open. The top bar shows "Updated … ago"; click it to refresh now. The customer portal refreshes every 30 seconds.

**Guided tour.** Opens on first sign-in, for staff and for customers. Stops for menus a person can't access are skipped. Replay it any time from the profile menu with **Take the tour**.

## Signing in and giving access

**Staff (Super Admins and Visa Consultants): one page, `/login`.** What a person sees afterwards follows their role and permissions. Old addresses `/admin/login` and `/consultant/login` forward to `/login`. Customers never see this page.

**Adding staff (Super Admin only).** Staff accounts → Add staff member → a temporary password is generated → Create account → send the details with **WhatsApp**, **Email** or **Copy all**. They must choose their own password the first time they sign in. Forgotten password: Super Admin resets it from the staff menu.

**Customers: the portal, `/portal/login`.** Start a visa application from a booking (Mark attended → Start visa application). On the Login step choose **Secure sign-in link** (recommended) or a username and password. With a link, the "Send a sign-in link" window opens as soon as the application is created: **WhatsApp** (their phone), **Email** (their address), **Copy** the link, or copy the full message to send yourself. The link works once, within 24 hours; they choose a password and then sign in with their username. A new link can be made any time from the application or customer page.

**Protection.** Passwords are stored only as bcrypt hashes; nobody, including Super Admins, can read them. Sign-in links are stored as hashes and work once. After 5 wrong passwords in 15 minutes, that account is paused for 15 minutes.
