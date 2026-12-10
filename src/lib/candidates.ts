import { addDays, startOfDay } from "date-fns";
import { eligibility, workloadLine, type Interval } from "./availability";
import { loadStaffDays } from "./staff";
import type { Candidate } from "@/components/assign-dialog";

const ORDER = { ELIGIBLE: 0, CONFLICT: 1, NOT_PERMITTED: 2, UNAVAILABLE: 3 };

/** Staff list for the assignment dialog, checked against the slot (or today when there is none). */
export async function candidatesFor(organizationId: string, slot: Interval | null, excludeBookingId?: string): Promise<Candidate[]> {
  const day = startOfDay(slot?.start ?? new Date());
  const staff = await loadStaffDays(organizationId, day, addDays(day, 1));
  return staff
    .map((s) => {
      const self = { ...s, appointments: s.appointments.filter((a) => a.bookingId !== excludeBookingId) };
      return { id: s.id, name: s.name, line: workloadLine(self, slot ? day : null), ...eligibility(self, slot) };
    })
    .sort((a, b) => ORDER[a.status] - ORDER[b.status] || a.name.localeCompare(b.name));
}
