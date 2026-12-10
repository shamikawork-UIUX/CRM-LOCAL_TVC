// Setup: the organization, starter countries, visa types, document checklists and the document library.
// Creates no logins and no sample data, so it is safe on the live database. Runs only once.
// Document lists are starting points only — review them in Settings → Countries against current embassy rules.
import { PrismaClient, type DocHandledBy, type ProcessType } from "@prisma/client";

const db = new PrismaClient();

type Doc = { name: string; instructions?: string; required?: boolean; handledBy?: DocHandledBy; reuseKey?: string };
type CountrySeed = {
  name: string;
  code: string;
  processType: ProcessType;
  days: number;
  notes?: string;
  visaTypes: { name: string; processingDays?: number; docs: Doc[] }[];
};

const passport: Doc = { name: "Passport bio page", instructions: "Clear colour scan of the photo page. Passport must be valid 6+ months after return.", reuseKey: "passport" };
const photo: Doc = { name: "Passport photo", instructions: "Recent photo on white background, taken within the last 6 months.", reuseKey: "photo" };
const bank: Doc = { name: "Bank statements (last 6 months)", instructions: "Stamped by the bank, or downloaded PDF." };
const employment: Doc = { name: "Employment letter / business registration", instructions: "On company letterhead, stating position, salary and approved leave." };
const ticket: Doc = { name: "Flight reservation", required: false, instructions: "We can arrange this for you if needed." };
const hotel: Doc = { name: "Hotel booking", required: false, instructions: "We can arrange this for you if needed." };
const insurance: Doc = { name: "Travel insurance", instructions: "Minimum EUR 30,000 medical cover for Schengen." };
const nic: Doc = { name: "National ID copy", reuseKey: "nic" };
const originalPassport: Doc = {
  name: "Original passport",
  handledBy: "CUSTOMER_SUBMITS_DIRECTLY",
  instructions: "Bring your original passport to the visa centre on your appointment date.",
};

const countries: CountrySeed[] = [
  {
    name: "Schengen (France, Italy, Germany…)", code: "EU", processType: "EMBASSY_SUBMISSION", days: 15,
    notes: "Apply at VFS / TLS. Biometrics in person.",
    visaTypes: [{ name: "Tourist (Type C)", docs: [passport, photo, bank, employment, ticket, hotel, insurance, nic, originalPassport] }],
  },
  {
    name: "United Kingdom", code: "GB", processType: "EMBASSY_SUBMISSION", days: 21,
    notes: "Online form by agency, biometrics at VFS.",
    visaTypes: [{ name: "Standard Visitor", docs: [passport, bank, employment, hotel, nic, originalPassport] }],
  },
  {
    name: "United States", code: "US", processType: "EMBASSY_SUBMISSION", days: 30,
    notes: "DS-160 by agency; customer attends interview with documents.",
    visaTypes: [{
      name: "B1/B2 Visitor", docs: [passport, photo, employment, bank,
        { name: "Interview documents", handledBy: "CUSTOMER_SUBMITS_DIRECTLY", instructions: "Carry originals of all financial and employment documents to the interview." }],
    }],
  },
  { name: "Canada", code: "CA", processType: "E_VISA_AGENCY", days: 30, visaTypes: [{ name: "Visitor (TRV)", docs: [passport, photo, bank, employment, nic, { name: "Travel history (previous visas)", required: false }] }] },
  { name: "Australia", code: "AU", processType: "E_VISA_AGENCY", days: 25, visaTypes: [{ name: "Visitor (subclass 600)", docs: [passport, bank, employment, nic] }] },
  { name: "Japan", code: "JP", processType: "EMBASSY_SUBMISSION", days: 7, visaTypes: [{ name: "Short-term tourist", docs: [passport, photo, bank, employment, { name: "Day-by-day itinerary" }, originalPassport] }] },
  { name: "United Arab Emirates", code: "AE", processType: "E_VISA_AGENCY", days: 4, visaTypes: [{ name: "30-day tourist e-visa", docs: [passport, photo] }] },
  { name: "Singapore", code: "SG", processType: "E_VISA_AGENCY", days: 5, visaTypes: [{ name: "Tourist e-visa", docs: [passport, photo, { name: "Hotel booking" }] }] },
  {
    name: "Thailand", code: "TH", processType: "E_VISA_CUSTOMER", days: 10,
    notes: "Customer applies on the official e-visa site; we provide a checklist.",
    visaTypes: [{ name: "Tourist e-visa", docs: [{ name: "Apply online on the official site", handledBy: "CUSTOMER_SUBMITS_DIRECTLY" }, { ...ticket, required: false }] }],
  },
  {
    name: "Maldives", code: "MV", processType: "VISA_ON_ARRIVAL", days: 0,
    notes: "Free 30-day visa on arrival. Needs IMUGA traveller declaration within 96h of travel.",
    visaTypes: [{ name: "Visa on arrival", docs: [{ name: "IMUGA traveller declaration", handledBy: "CUSTOMER_SUBMITS_DIRECTLY", instructions: "Complete online within 96 hours before arrival." }] }],
  },
];

async function main() {
  if (await db.organization.findFirst()) {
    console.log("Already set up: nothing changed. (Sample data for testing: npm run db:demo)");
    return;
  }
  const org = await db.organization.create({ data: { name: "TVC Visa Management" } });

  for (const c of countries) {
    await db.country.create({
      data: {
        organizationId: org.id, name: c.name, code: c.code, processType: c.processType, typicalProcessingDays: c.days, notes: c.notes,
        visaTypes: {
          create: c.visaTypes.map((v) => ({
            name: v.name,
            processingDays: v.processingDays,
            templates: {
              create: v.docs.map((d, i) => ({
                name: d.name, instructions: d.instructions, required: d.required ?? true,
                handledBy: d.handledBy ?? "AGENCY_COLLECTS", reuseKey: d.reuseKey, sortOrder: i,
              })),
            },
          })),
        },
      },
    });
  }

  // Document library: one entry per document name, linked back to the checklists that use it.
  for (const t of await db.documentTemplate.findMany({ where: { visaType: { country: { organizationId: org.id } } } })) {
    const lib = (await db.libraryDocument.findFirst({ where: { organizationId: org.id, name: t.name } }))
      ?? (await db.libraryDocument.create({ data: { organizationId: org.id, name: t.name, instructions: t.instructions, handledBy: t.handledBy, reuseKey: t.reuseKey } }));
    await db.documentTemplate.update({ where: { id: t.id }, data: { libraryDocumentId: lib.id } });
  }
  console.log(`Set up: ${countries.length} countries and their checklists, ${await db.libraryDocument.count()} library documents.`);
  console.log("No logins are created. Next: npm run admin:create -- --email you@company.com --name \"Your Name\"");
}

main().finally(() => db.$disconnect());
