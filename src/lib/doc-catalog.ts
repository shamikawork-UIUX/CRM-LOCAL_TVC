/** Shared options for documents, so every screen uses the same words. */

export const DOC_CATEGORIES = [
  { key: "IDENTITY", label: "Identity", hint: "Passport, photo, ID card" },
  { key: "MONEY", label: "Money", hint: "Bank statements, payslips, sponsor letters" },
  { key: "WORK", label: "Work & study", hint: "Employment, business or school letters" },
  { key: "TRAVEL", label: "Travel", hint: "Flights, hotels, insurance, itinerary" },
  { key: "FAMILY", label: "Family", hint: "Birth and marriage certificates" },
  { key: "FORMS", label: "Forms & steps", hint: "Online forms, declarations, interviews" },
  { key: "OTHER", label: "Other", hint: "Anything else" },
] as const;
export type DocCategory = (typeof DOC_CATEGORIES)[number]["key"];
export const categoryLabel = (k: string) => DOC_CATEGORIES.find((c) => c.key === k)?.label ?? "Other";
export const isCategory = (k: string | null | undefined): k is DocCategory => DOC_CATEGORIES.some((c) => c.key === k);

/** "Reuse" lets an approved file carry over to the customer's next application. */
export const REUSE_OPTIONS = [
  { key: "", label: "Don't reuse" },
  { key: "passport", label: "Passport" },
  { key: "photo", label: "Passport photo" },
  { key: "nic", label: "National ID" },
  { key: "birth_certificate", label: "Birth certificate" },
  { key: "marriage_certificate", label: "Marriage certificate" },
] as const;
export const reuseLabel = (k: string | null | undefined) => REUSE_OPTIONS.find((r) => r.key === (k ?? ""))?.label ?? "Don't reuse";

/** Who handles a document. Same three choices on every screen. */
export const HANDLED = {
  AGENCY_COLLECTS: { label: "Upload", short: "Upload", hint: "They upload it to us. We check it." },
  UPLOAD_AND_ORIGINAL: { label: "Upload + bring original", short: "Upload + original", hint: "They upload a copy now and bring the original to the appointment." },
  CUSTOMER_SUBMITS_DIRECTLY: { label: "Customer does it", short: "Customer does it", hint: "Nothing to upload. They do it themselves, e.g. an online form. Shown as a task." },
} as const;
export type Handled = keyof typeof HANDLED;
export const isHandled = (k: unknown): k is Handled => typeof k === "string" && k in HANDLED;
export const handledLabel = (k: string) => (isHandled(k) ? HANDLED[k].short : "Upload");
