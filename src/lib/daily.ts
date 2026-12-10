import { db } from "./db";
import { appBaseUrl, sendMail } from "./email";
import { notifyAdmins, notifyStaff, sendDocumentRequest } from "./notify";
import { endOfDay } from "date-fns";
import { delayReasons, readSettings, reminderDue } from "./rules";
import { logActivity } from "./activity";

/**
 * Daily job: recompute delay flags, send throttled customer reminders (one email per application),
 * and email each salesperson a digest of their delayed work.
 */
export async function runDaily(now = new Date()) {
  const orgs = await db.organization.findMany();
  const result = { checked: 0, delayed: 0, remindersSent: 0, digests: 0, followUps: 0 };

  for (const org of orgs) {
    const settings = readSettings(org.settings);
    const apps = await db.application.findMany({
      where: { organizationId: org.id, stage: { notIn: ["HANDED_OVER", "CLOSED"] } },
      include: {
        customer: true,
        assignedTo: true,
        visaType: { include: { country: true } },
        documents: { include: { reminders: true } },
      },
    });

    const digest = new Map<string, { email: string; name: string; lines: string[] }>();

    for (const a of apps) {
      result.checked++;
      const reasons = delayReasons(
        {
          stage: a.stage,
          stageChangedAt: a.stageChangedAt,
          travelDate: a.travelDate,
          processingDays: a.visaType.processingDays ?? a.visaType.country.typicalProcessingDays,
          docs: a.documents,
        },
        now,
      );
      const isDelayed = reasons.length > 0;
      const delayReason = reasons.join("; ") || null;
      if (isDelayed !== a.isDelayed || delayReason !== a.delayReason) {
        await db.application.update({ where: { id: a.id }, data: { isDelayed, delayReason } });
        if (isDelayed && !a.isDelayed)
          await logActivity(db, org.id, "APPLICATION", a.id, { type: "SYSTEM" }, "marked_delayed", { reasons });
      }
      if (isDelayed) {
        result.delayed++;
        if (a.assignedTo) {
          const d = digest.get(a.assignedTo.id) ?? { email: a.assignedTo.email, name: a.assignedTo.name, lines: [] };
          d.lines.push(`• ${a.customer.fullName} — ${a.visaType.country.name} ${a.visaType.name}: ${delayReason}`);
          digest.set(a.assignedTo.id, d);
        }
      }

      // reminders: if any open doc is due a reminder, send one combined email and record it on each open doc
      const due = a.documents.filter((d) => reminderDue(d, d.reminders.map((r) => r.sentAt), settings, now));
      if (due.length && a.customer.email) {
        const r = await sendDocumentRequest(a.id, "reminder");
        if (r.sent) {
          await db.reminder.createMany({
            data: due.map((d) => ({ applicationId: a.id, applicationDocumentId: d.id, sentAt: now })),
          });
          await logActivity(db, org.id, "APPLICATION", a.id, { type: "SYSTEM" }, "reminder_sent", { documents: due.map((d) => d.name) });
          result.remindersSent++;
        }
      }
    }

    // follow-ups due today (or missed): remind the consultant once per follow-up date
    const dueFollowUps = await db.booking.findMany({
      where: { organizationId: org.id, status: "FOLLOW_UP", followUpAt: { lte: endOfDay(now) }, followUpNotifiedAt: null },
    });
    for (const b of dueFollowUps) {
      const title = `Follow up with ${b.name} today`;
      if (b.assignedToId) await notifyStaff(b.assignedToId, title, `/bookings/${b.id}`, true);
      else await notifyAdmins(org.id, title, `/bookings/${b.id}`);
      await db.booking.update({ where: { id: b.id }, data: { followUpNotifiedAt: now } });
      result.followUps++;
    }

    for (const d of digest.values()) {
      await sendMail({
        to: d.email,
        subject: d.lines.length > 1 ? `${d.lines.length} delayed applications need attention` : "1 delayed application needs attention",
        heading: `Good morning ${d.name}`,
        lines: ["These applications are behind schedule:", ...d.lines],
        cta: { label: "Open delayed list", url: `${await appBaseUrl()}/applications?filter=delayed` },
      });
      result.digests++;
    }
  }
  return result;
}
