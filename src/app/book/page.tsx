import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { date, str } from "@/lib/forms";
import { sendMail } from "@/lib/email";
import { nextRef, bookingRef } from "@/lib/refs";
import { notifyAdmins } from "@/lib/notify";
import { Field } from "@/components/ui";
import { ActionForm, Submit } from "@/components/client";
import { CheckedInput } from "@/components/checked-input";
import { run } from "@/lib/safe-action";
import type { FormState } from "@/lib/form-state";
import { readEmail, readFutureDate, readName, readPhone, readText } from "@/lib/read";
import { PhoneInput } from "@/components/phone-input";
import { SlotPicker } from "@/components/slot-picker";

export const metadata = { title: "Book a visa consultation" };

/** Dates in the past are typos on a booking form: drop them rather than store them. */
const future = (d: Date | null) => (d && d.getTime() > Date.now() - 864e5 ? d : null);

async function submit(prev: FormState, fd: FormData): Promise<FormState> {
  "use server";
  return run(prev, async () => {
  if (str(fd, "website")) redirect("/book?sent=1"); // honeypot: bots fill hidden fields
  // checked before anything is saved; the message shows above the button
  const name = readName(fd, "name", "Full name");
  const phone = readPhone(fd, true);
  const email = readEmail(fd);
  const travelDate = readFutureDate(fd, "travelDate", "Travel date");
  const notes = readText(fd, "notes", 2000, "Your message");
  const org = await db.organization.findFirstOrThrow();
  const countryId = str(fd, "countryId");
  // Looked up before the transaction: a second connection inside it waits on the first (and times out).
  const country = countryId ? await db.country.findFirst({ where: { id: countryId, organizationId: org.id }, select: { id: true } }) : null;
  const b = await db.$transaction(async (tx) => tx.booking.create({
    data: {
      ref: await nextRef(tx, org.id, "booking"),
      organizationId: org.id,
      source: "WEB_FORM",
      name,
      phone,
      email,
      destinationCountryId: country?.id ?? null,
      travelDate,
      consultationAt: future(date(fd, "consultationAt")),
      notes,
    },
  }));
  await notifyAdmins(org.id, `New website booking ${bookingRef(b.ref)} (${b.name}) needs a Visa Consultant`, `/bookings/${b.id}`);
  await logActivity(db, org.id, "BOOKING", b.id, { type: "SYSTEM" }, "created", { note: "via web form" });
  if (b.email) {
    await sendMail({
      to: b.email,
      subject: "We received your visa inquiry",
      heading: `Thank you, ${b.name}`,
      lines: ["We have received your request. One of our visa consultants will contact you shortly to confirm your consultation."],
    });
  }
  redirect("/book?sent=1");
  });
}

export default async function BookPage({ searchParams }: { searchParams: Promise<{ sent?: string }> }) {
  const { sent } = await searchParams;
  const today = new Date().toLocaleDateString("en-CA"); // yyyy-mm-dd
  const countries = await db.country.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } });
  return (
    <main className="mx-auto max-w-lg p-4 py-10">
      <h1 className="text-display font-semibold">Book a visa consultation</h1>
      <p className="mb-6 text-body text-ink-3">Tell us where you are going. A consultant will call you to confirm a time.</p>
      {sent ? (
        <div className="card p-6 text-center">
          <p className="text-body-lg font-medium text-brand">Thank you — we have your request.</p>
          <p className="mt-1 text-body text-ink-3">We will contact you shortly.</p>
        </div>
      ) : (
        <ActionForm action={submit} inline className="card grid gap-4 sm:grid-cols-2 p-6">
          <div className="sm:col-span-2"><Field label="Full name *"><CheckedInput kind="name" label="Full name" name="name" required autoComplete="name" placeholder="e.g. Nimal Perera" /></Field></div>
          <Field label="Phone / WhatsApp *"><PhoneInput required /></Field>
          <Field label="Email"><CheckedInput kind="email" name="email" autoComplete="email" placeholder="name@gmail.com" /></Field>
          <Field label="Destination">
            <select name="countryId" className="input"><option value="">Not sure yet</option>{countries.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          </Field>
          <Field label="Planned travel date"><CheckedInput kind="future" label="Travel date" name="travelDate" min={today} /></Field>
          <div className="sm:col-span-2"><SlotPicker name="consultationAt" label="Preferred consultation time" hint="Optional. A consultant will confirm the time with you." /></div>
          <div className="sm:col-span-2"><Field label="Anything we should know?"><textarea name="notes" rows={3} maxLength={2000} className="input" /></Field></div>
          <input name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
          <div className="sm:col-span-2"><Submit className="btn-primary w-full" pending="Sending…">Request consultation</Submit></div>
        </ActionForm>
      )}
    </main>
  );
}
