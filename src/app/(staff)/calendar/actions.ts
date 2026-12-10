"use server";
import { revalidatePath } from "next/cache";
import type { UnavailableType } from "@prisma/client";
import { addDays, format } from "date-fns";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { requireStaff, staffActor } from "@/lib/permissions";
import { reqStr, str } from "@/lib/forms";
import { notifyAdmins } from "@/lib/notify";
import type { FormState } from "@/lib/form-state";
import { run, UserError } from "@/lib/safe-action";
import { flash } from "@/lib/flash";
import { readChoice, readText } from "@/lib/read";

const at = (d: string, t: string) => new Date(`${d}T${t}:00`);

const UNAVAILABLE_TYPES: UnavailableType[] = ["LEAVE", "PERSONAL", "OTHER"];

export async function addUnavailable(prev: FormState, fd: FormData) {
  return run(prev, async () => {
  const u = await requireStaff();
  const userId = u.role === "ADMIN" ? reqStr(fd, "userId") : u.id;
  const user = await db.user.findFirst({ where: { id: userId, organizationId: u.organizationId } });
  if (!user) throw new UserError("Choose a visa consultant.");
  const allDay = fd.get("allDay") === "on";
  const startDate = reqStr(fd, "startDate");
  const endDate = str(fd, "endDate") ?? startDate;
  const startsAt = allDay ? at(startDate, "00:00") : at(startDate, reqStr(fd, "startTime"));
  const endsAt = allDay ? addDays(at(endDate, "00:00"), 1) : at(endDate, reqStr(fd, "endTime"));
  if (isNaN(startsAt.getTime()) || isNaN(endsAt.getTime())) throw new UserError("Check the dates and times.");
  if (!(endsAt > startsAt)) throw new UserError("The end must be after the start. Check the dates and times.");
  if (endsAt.getTime() - startsAt.getTime() > 366 * 864e5) throw new UserError("Time off can be at most a year at a time.");

  await db.unavailablePeriod.create({
    data: { organizationId: u.organizationId, userId, type: readChoice<UnavailableType>(fd, "type", UNAVAILABLE_TYPES, "LEAVE"), startsAt, endsAt, allDay, reason: readText(fd, "reason", 300, "Reason") },
  });
  await logActivity(db, u.organizationId, "STAFF", userId, staffActor(u), "unavailable_added", { to: user.name, note: `${format(startsAt, "d MMM")}${allDay && endDate !== startDate ? `–${format(addDays(endsAt, -1), "d MMM")}` : ""}` });

  // bookings already assigned in that window need someone else
  const clashes = await db.booking.count({ where: { assignedToId: userId, consultationStatus: "SCHEDULED", consultationAt: { gte: startsAt, lt: endsAt } } });
  if (clashes) await notifyAdmins(u.organizationId, `${user.name} is unavailable during ${clashes} assigned consultation${clashes === 1 ? "" : "s"} — reassign them`, "/calendar");
  await flash(`Unavailable period added for ${user.name}.${clashes ? ` ${clashes} booking${clashes === 1 ? " needs" : "s need"} reassigning.` : ""}`);
  revalidatePath("/calendar");
  revalidatePath("/dashboard");
  });
}

export async function removeUnavailable(fd: FormData) {
  const u = await requireStaff();
  const p = await db.unavailablePeriod.findFirst({ where: { id: reqStr(fd, "id"), organizationId: u.organizationId } });
  if (!p || (u.role !== "ADMIN" && p.userId !== u.id)) throw new Error("Not found");
  await db.unavailablePeriod.delete({ where: { id: p.id } });
  await flash("Unavailable period removed.");
  revalidatePath("/calendar");
  revalidatePath("/dashboard");
}
