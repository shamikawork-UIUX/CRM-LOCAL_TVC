import { addMinutes } from "date-fns";
import { db } from "./db";
import { ALL_PERMISSIONS, readAccess } from "./access";
import type { StaffDay } from "./availability";

const OPEN_BOOKING = ["NEW", "ASSIGNED", "CONSULTED"] as const;
const CLOSED_STAGES = ["DECISION", "HANDED_OVER", "CLOSED"] as const;

/** Every staff member with their appointments, time off and open work in [from, to). */
export async function loadStaffDays(organizationId: string, from: Date, to: Date, opts: { includeInactive?: boolean; salesOnly?: boolean } = {}): Promise<StaffDay[]> {
  const users = await db.user.findMany({
    where: { organizationId, ...(opts.includeInactive ? {} : { active: true }), ...(opts.salesOnly ? { role: "SALES" as const } : {}) },
    orderBy: { name: "asc" },
    include: {
      bookings: {
        where: { consultationAt: { gte: new Date(from.getTime() - 864e5), lt: to }, consultationStatus: "SCHEDULED", status: { in: [...OPEN_BOOKING] } },
        select: { id: true, name: true, consultationAt: true, durationMin: true },
      },
      unavailable: { where: { startsAt: { lt: to }, endsAt: { gt: from } } },
      _count: {
        select: {
          bookings: { where: { status: { in: [...OPEN_BOOKING] } } },
          applications: { where: { stage: { notIn: [...CLOSED_STAGES] } } },
        },
      },
    },
  });
  return users.map((u) => ({
    id: u.id,
    name: u.name,
    active: u.active,
    access: u.role === "ADMIN" ? { preset: "CUSTOM", scope: "ALL", perms: ALL_PERMISSIONS } : readAccess(u.access),
    workDays: u.workDays,
    workStart: u.workStart,
    workEnd: u.workEnd,
    appointments: u.bookings.map((b) => ({ start: b.consultationAt!, end: addMinutes(b.consultationAt!, b.durationMin), with: b.name, bookingId: b.id })),
    unavailable: u.unavailable.map((p) => ({ start: p.startsAt, end: p.endsAt, type: p.type, allDay: p.allDay })),
    openItems: u._count.bookings + u._count.applications,
  }));
}
