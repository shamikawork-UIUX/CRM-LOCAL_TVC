"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { requireStaff, staffActor, can } from "@/lib/permissions";
import { reqStr, str } from "@/lib/forms";
import { createApplication, matchOrCreateCustomer, isNewCustomer } from "@/lib/convert";
import { notifyAssignment, sendDocumentRequest, sendPortalLogin } from "@/lib/notify";
import { putObject, validateFile } from "@/lib/storage";
import { appRef } from "@/lib/refs";
import { flash } from "@/lib/flash";
import type { FormState } from "@/lib/form-state";
import { requireFor, run, UserError } from "@/lib/safe-action";
import { readEmail, readName, readNationality, readPassportNo, readPhone } from "@/lib/read";
import { dobProblem, passportExpiryProblem } from "@/lib/validate";

const isoDate = (v: string | null | undefined) => {
  if (!v) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new Error("Dates must be valid calendar dates.");
  const d = new Date(v + "T00:00:00Z");
  if (Number.isNaN(d.getTime())) throw new Error("Dates must be valid calendar dates.");
  return d;
};

/** Used by the passport scanner: tells staff when this passport already belongs to a customer. */
export async function findCustomerByPassport(passportNo: string) {
  const u = await requireStaff();
  if (!can(u, "applications.create")) return null;
  const no = passportNo.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (no.length < 5) return null;
  const c = await db.customer.findFirst({ where: { organizationId: u.organizationId, passportNo: no }, select: { id: true, fullName: true } });
  return c;
}

/**
 * "Create visa application" wizard: profile → portal login → (optional) application, in one go.
 * Works from a booking (marks it converted) or from scratch.
 */
/** Wizard submit: returns a readable error (shown in the wizard) instead of a crash page. */
export async function createFromWizard(prev: FormState, fd: FormData): Promise<FormState> {
  return run(prev, () => createFromWizardInner(fd));
}

async function createFromWizardInner(fd: FormData) {
  const u = await requireFor("customers.create");
  const createApp = fd.get("createApp") === "on";
  if (createApp && !can(u, "applications.create")) throw new UserError("You don't have permission to create visa applications. Untick “Create a visa application”, or ask a Super Admin.");

  const bookingId = str(fd, "bookingId");
  const booking = bookingId ? await db.booking.findFirst({ where: { id: bookingId, organizationId: u.organizationId } }) : null;
  if (booking?.status === "CONVERTED") throw new UserError("This booking already has a visa application. Refresh the page to see it.");

  const username = str(fd, "username")?.toLowerCase();
  const byLink = fd.get("loginMethod") === "link";
  const password = byLink ? undefined : str(fd, "password");
  if (username && !/^[a-z0-9._@-]{3,60}$/.test(username)) throw new Error("Usernames use letters, numbers, dots, dashes or @ only.");
  if (password && password.length < 8) throw new Error("The temporary password needs at least 8 characters.");
  const passwordHash = password ? await bcrypt.hash(password, 10) : null;

  // Customer details (typed or from the passport scan) are checked before anything is saved.
  const person = {
    fullName: readName(fd, "fullName", "Full name"),
    email: readEmail(fd),
    phone: readPhone(fd, true),
    passportNo: readPassportNo(fd),
    nationality: readNationality(fd),
    dob: isoDate(str(fd, "dob")),
    passportExpiry: isoDate(str(fd, "passportExpiry")),
  };
  const dateProblem = dobProblem(person.dob) ?? passportExpiryProblem(person.passportExpiry, person.dob);
  if (dateProblem) throw new UserError(dateProblem);

  const photo = fd.get("photo");
  const hasPhoto = photo instanceof File && photo.size > 0;
  if (hasPhoto) {
    const err = validateFile(photo.type, photo.size);
    if (err || !photo.type.startsWith("image/")) throw new Error(err ?? "Profile picture must be a JPG or PNG.");
  }

  const started = Date.now();
  const result = await db.$transaction(async (tx) => {
    const customer = await matchOrCreateCustomer(tx, u.organizationId, {
      ...person,
    });
    if (username) {
      const taken = await tx.customer.findFirst({ where: { username, id: { not: customer.id } } });
      if (taken) throw new UserError(`The username “${username}” is already taken. Pick another on the Login step.`);
    }
    if (username || passwordHash) {
      await tx.customer.update({
        where: { id: customer.id },
        data: {
          ...(username ? { username } : {}),
          ...(passwordHash ? { passwordHash, mustChangePassword: fd.get("mustChange") === "on" } : {}),
        },
      });
      await logActivity(tx, u.organizationId, "CUSTOMER", customer.id, staffActor(u), "login_created", { note: username ?? undefined });
    }

    let app = null;
    if (createApp) {
      const assignedToId = str(fd, "assignedToId") ?? booking?.assignedToId ?? null;
      app = await createApplication(tx, {
        organizationId: u.organizationId,
        customerId: customer.id,
        visaTypeId: reqStr(fd, "visaTypeId"),
        templateIds: fd.getAll("templateIds").map(String),
        libraryIds: fd.getAll("libraryIds").map(String),
        assignedToId,
        bookingId: booking?.id,
        travelDate: booking?.travelDate,
        purpose: booking?.purpose,
        requestNow: true,
        actor: staffActor(u),
      });
    }
    if (booking) {
      await tx.booking.update({
        where: { id: booking.id },
        data: { customerId: customer.id, ...(app ? { status: "CONVERTED", consultationStatus: "ATTENDED" } : {}) },
      });
      if (app) await logActivity(tx, u.organizationId, "BOOKING", booking.id, staffActor(u), "converted", { ref: appRef(app.application.ref) });
    }
    // after linking, so the consultant who owns the booking/application is told
    if (isNewCustomer(customer, started)) await logActivity(tx, u.organizationId, "CUSTOMER", customer.id, staffActor(u), "customer_created", app ? { ref: appRef(app.application.ref) } : undefined);
    return { customer, app };
  });

  if (hasPhoto) {
    const key = `customers/${result.customer.id}/photo-${Date.now()}.${photo.type.split("/")[1] ?? "jpg"}`;
    await putObject(key, Buffer.from(await photo.arrayBuffer()), photo.type);
    await db.customer.update({ where: { id: result.customer.id }, data: { photoKey: key } });
  }

  const sendEmail = fd.get("sendEmail") === "on";
  const login = result.customer.username ?? username;
  const emailed = password && login && sendEmail ? (await sendPortalLogin({ fullName: result.customer.fullName, email: result.customer.email, username: login }, password)).sent : false;
  if (result.app) {
    if (result.app.requestedCount) await sendDocumentRequest(result.app.application.id, "request");
    const to = result.app.application.assignedToId;
    if (to && to !== u.id) await notifyAssignment("application", result.app.application.id, to, `${appRef(result.app.application.ref)} (${result.customer.fullName})`);
  }

  const creds = password && login ? ` Login: ${login} / ${password}${emailed ? " (also emailed)" : " — share it with the customer"}.` : "";
  await flash(result.app ? `${appRef(result.app.application.ref)} created for ${result.customer.fullName}.${creds}` : `Profile created for ${result.customer.fullName}.${creds}`, undefined, !!creds);
  revalidatePath("/bookings");
  revalidatePath("/applications");
  // Link chosen: land on the page with the "Send a sign-in link" window already open.
  const share = byLink && can(u, "customers.edit") ? "?share=1" : "";
  redirect(result.app ? `/applications/${result.app.application.id}${share}` : `/customers/${result.customer.id}${share}`);
}
