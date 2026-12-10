import { db } from "./db";
import { appBaseUrl, sendMail } from "./email";

const portalUrl = async (path = "/portal") => `${await appBaseUrl()}${path}`;

/** Emails the customer one message listing every outstanding document, with a link to the portal sign-in. */
export async function sendDocumentRequest(applicationId: string, kind: "request" | "reminder" = "request", message?: string | null) {
  const app = await db.application.findUniqueOrThrow({
    where: { id: applicationId },
    include: {
      customer: true,
      visaType: { include: { country: true } },
      documents: { where: { status: { in: ["REQUESTED", "REJECTED"] } }, orderBy: { sortOrder: "asc" } },
    },
  });
  if (!app.customer.email) return { sent: false, reason: "Customer has no email" };
  if (!app.documents.length) return { sent: false, reason: "Nothing outstanding" };

  const due = app.documents.map((d) => d.dueAt).filter(Boolean).sort((a, b) => a!.getTime() - b!.getTime())[0];
  await sendMail({
    to: app.customer.email,
    subject:
      kind === "reminder"
        ? `Reminder: documents needed for your ${app.visaType.country.name} visa`
        : `Documents needed for your ${app.visaType.country.name} visa`,
    heading: `Hi ${app.customer.fullName}`,
    lines: [
      ...(message ? [message] : []),
      kind === "reminder"
        ? "We are still waiting for the documents below to continue your visa application:"
        : "To start your visa application, please upload the documents below:",
      ...app.documents.map((d) => `• ${d.name}${d.status === "REJECTED" && d.rejectionNote ? ` — please re-upload: ${d.rejectionNote}` : ""}`),
      ...(due ? [`Please upload by ${due.toDateString()}.`] : []),
      ...(app.customer.username ? [`Sign in with your username: ${app.customer.username}`] : []),
    ],
    cta: { label: "Upload documents", url: await portalUrl(`/portal/applications/${app.id}`) },
  });
  return { sent: true };
}

/** Sends the customer their portal username and temporary password. */
export async function sendPortalLogin(c: { fullName: string; email: string | null; username: string }, password: string) {
  if (!c.email) return { sent: false };
  return sendMail({
    to: c.email,
    subject: "Your visa portal login",
    heading: `Hi ${c.fullName}`,
    lines: [
      "We have created your account so you can follow your visa application and upload documents.",
      `Username: ${c.username}`,
      `Temporary password: ${password}`,
      "You will be asked to choose your own password when you first sign in.",
    ],
    cta: { label: "Sign in", url: await portalUrl("/portal/login") },
  });
  return { sent: true };
}

/** In-app notification (bell) for one staff member, plus an email when asked. */
export async function notifyStaff(userId: string, title: string, href?: string, email = false, priority: "IMPORTANT" | "INFO" = "IMPORTANT") {
  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user || !user.active) return;
  await db.notification.create({ data: { organizationId: user.organizationId, userId, title, href, priority } });
  if (email) {
    await sendMail({ to: user.email, subject: title, heading: `Hi ${user.name}`, lines: [title], cta: href ? { label: "Open", url: `${await appBaseUrl()}${href}` } : undefined });
  }
}

/** Notifies every active admin (e.g. a new booking needs a Visa Consultant). */
export async function notifyAdmins(organizationId: string, title: string, href?: string, priority: "IMPORTANT" | "INFO" = "IMPORTANT") {
  const admins = await db.user.findMany({ where: { organizationId, role: "ADMIN", active: true } });
  if (admins.length) await db.notification.createMany({ data: admins.map((a) => ({ organizationId, userId: a.id, title, href, priority })) });
}

export async function notifyAssignment(kind: "booking" | "application", id: string, userId: string, label: string) {
  const href = kind === "booking" ? `/bookings/${id}` : `/applications/${id}`;
  await notifyStaff(userId, `${label} was assigned to you`, href, true);
}
