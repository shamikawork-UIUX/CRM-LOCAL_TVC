import { db } from "./db";
import type { WizardData } from "@/components/wizard";

const slug = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, ".").replace(/^\.|\.$/g, "").slice(0, 40);

/** Everything the "Create visa application" wizard needs, prefilled from a booking or customer. */
export async function wizardData(
  organizationId: string,
  from: { bookingId?: string; name: string; email?: string | null; phone: string; countryId?: string | null; assignedToId?: string | null; customerId?: string | null },
): Promise<WizardData> {
  const [countries, library, staff, customer] = await Promise.all([
    db.country.findMany({
      where: { organizationId },
      orderBy: { name: "asc" },
      include: { visaTypes: { orderBy: { name: "asc" }, include: { templates: { orderBy: { sortOrder: "asc" } } } } },
    }),
    db.libraryDocument.findMany({ where: { organizationId }, orderBy: { name: "asc" } }),
    db.user.findMany({ where: { organizationId, active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    from.customerId ? db.customer.findUnique({ where: { id: from.customerId } }) : from.email ? db.customer.findFirst({ where: { organizationId, email: from.email.toLowerCase() } }) : null,
  ]);
  let suggestion = customer?.username ?? slug(from.email?.split("@")[0] || from.name);
  if (!customer?.username && (await db.customer.findFirst({ where: { username: suggestion } }))) suggestion = `${suggestion}${Math.floor(Math.random() * 90 + 10)}`;
  return {
    bookingId: from.bookingId,
    prefill: { fullName: from.name, email: from.email ?? "", phone: from.phone, countryId: from.countryId ?? null, assignedToId: from.assignedToId ?? null },
    hasLogin: !!customer?.passwordHash,
    usernameSuggestion: suggestion,
    countries: countries.map((c) => ({ id: c.id, name: c.name })),
    visaTypes: countries.flatMap((c) => c.visaTypes.map((v) => ({
      id: v.id,
      countryId: c.id,
      label: `${c.name} · ${v.name}`,
      docs: v.templates.map((t) => ({ id: t.id, name: t.name, instructions: t.instructions, required: t.required })),
    }))),
    library: library.map((l) => ({ id: l.id, name: l.name, instructions: l.instructions })),
    staff,
  };
}
