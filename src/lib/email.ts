import { Resend } from "resend";

const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;
const from = process.env.EMAIL_FROM ?? "Visa Desk <visa@example.com>";
export { appBaseUrl } from "./url";

export type Mail = { to: string; subject: string; heading: string; lines: string[]; cta?: { label: string; url: string } };

function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export function renderMail(m: Mail) {
  const body = m.lines.map((l) => `<p style="margin:0 0 12px">${esc(l)}</p>`).join("");
  const cta = m.cta
    ? `<p><a href="${esc(m.cta.url)}" style="background:#0b6fd6;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;display:inline-block">${esc(m.cta.label)}</a></p>`
    : "";
  return `<div style="font-family:system-ui,sans-serif;max-width:560px;margin:auto;color:#111"><h2>${esc(m.heading)}</h2>${body}${cta}</div>`;
}

/** Whether real emails go out (a Resend key is set). Without it, emails are only logged. */
export const emailEnabled = !!resend;

/** Sends an email. In dev (no RESEND_API_KEY) it logs to the console so flows can be tested. */
export async function sendMail(m: Mail): Promise<{ sent: boolean; error?: string }> {
  if (!resend) {
    console.log(`\n[email] to=${m.to} subject="${m.subject}"\n  ${m.lines.join("\n  ")}${m.cta ? `\n  ${m.cta.label}: ${m.cta.url}` : ""}\n`);
    return { sent: false, error: "Email isn't set up yet" };
  }
  try {
    // Resend reports problems (unverified sender domain, bad address…) in `error` rather than throwing.
    const { error } = await resend.emails.send({ from, to: m.to, subject: m.subject, html: renderMail(m) });
    if (error) {
      console.error(`[email] not sent to ${m.to}: ${error.message}`);
      return { sent: false, error: error.message };
    }
    return { sent: true };
  } catch (e) {
    console.error(`[email] not sent to ${m.to}:`, e);
    return { sent: false, error: "The email service couldn't be reached" };
  }
}
