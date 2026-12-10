import Link from "next/link";
import { notFound } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { can, staffActor, customerScope, requirePermission } from "@/lib/permissions";
import type { FormState } from "@/lib/form-state";
import { requireFor, run, UserError } from "@/lib/safe-action";
import { generatePassword } from "@/lib/passwords";
import { reqStr } from "@/lib/forms";
import bcrypt from "bcryptjs";
import { sendPortalLogin } from "@/lib/notify";
import { flash } from "@/lib/flash";
import { AppBadge, Badge, DocBadge, Field, fmtDate, PageHeader, toInputDate } from "@/components/ui";
import { ActionForm, Check, Dialog, DialogBody, DialogClose, DialogFooter, Submit } from "@/components/client";
import { Timeline } from "@/components/timeline";
import { SignInLinkDialog } from "@/components/sign-in-link";
import { PhoneInput } from "@/components/phone-input";
import { readDob, readEmail, readName, readNationality, readPassportExpiry, readPassportNo, readPhone, readText, readUsername } from "@/lib/read";
import { CheckedInput } from "@/components/checked-input";

async function save(prev: FormState, fd: FormData) {
  "use server";
  return run(prev, async () => {
  const u = await requireFor("customers.edit");
  const id = reqStr(fd, "id");
  const c = await db.customer.findFirst({ where: { id, ...customerScope(u) } });
  if (!c) throw new UserError("This customer was removed. Refresh the page.");
  const fullName = readName(fd, "fullName", "Full name"), phone = readPhone(fd, true);
  const dob = readDob(fd);
  const passportNo = readPassportNo(fd);
  if (passportNo) {
    const twin = await db.customer.findFirst({ where: { organizationId: u.organizationId, passportNo, id: { not: id } }, select: { fullName: true } });
    if (twin) throw new UserError(`Passport ${passportNo} is already saved for ${twin.fullName}. Check the number, or open that customer instead.`);
  }
  await db.customer.update({
    where: { id },
    data: {
      fullName, phone, email: readEmail(fd),
      passportNo, passportExpiry: readPassportExpiry(fd, dob), nationality: readNationality(fd),
      dob, address: readText(fd, "address", 300, "Address"),
    },
  });
  await logActivity(db, u.organizationId, "CUSTOMER", id, staffActor(u), "customer_updated");
  await flash(`${fullName}'s details saved.`);
  revalidatePath(`/customers/${id}`);
  });
}

async function setLogin(prev: FormState, fd: FormData) {
  "use server";
  return run(prev, async () => {
  const u = await requireFor("customers.edit");
  const c = await db.customer.findFirst({ where: { id: reqStr(fd, "id"), ...customerScope(u) } });
  if (!c) throw new UserError("This customer was removed. Refresh the page.");
  const username = readUsername(fd);
  if (!username) throw new UserError("Enter a username.");
  if (await db.customer.findFirst({ where: { username, id: { not: c.id } } })) throw new UserError(`The username “${username}” is already taken. Try another.`);
  const password = reqStr(fd, "password");
  if (password.length < 8) throw new UserError("The temporary password needs at least 8 characters.");
  await db.customer.update({ where: { id: c.id }, data: { username, passwordHash: await bcrypt.hash(password, 10), mustChangePassword: true } });
  const sent = fd.get("sendEmail") === "on" && c.email ? (await sendPortalLogin({ fullName: c.fullName, email: c.email, username }, password)).sent : false;
  await logActivity(db, u.organizationId, "CUSTOMER", c.id, staffActor(u), "login_created", { note: username });
  await flash(`Login set: ${username} / ${password}${sent ? " (emailed)" : " — share it with the customer"}.`, undefined, true);
  revalidatePath(`/customers/${c.id}`);
  });
}

export default async function CustomerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ share?: string }> }) {
  const sp = await searchParams;
  const u = await requirePermission("customers.view");
  const { id } = await params;
  const c = await db.customer.findFirst({
    where: { id, ...customerScope(u) },
    include: {
      applications: {
        orderBy: { createdAt: "desc" },
        include: { visaType: { include: { country: true } }, documents: { where: { files: { some: {} } }, include: { files: { orderBy: { version: "desc" }, take: 1 } } } },
      },
    },
  });
  if (!c) notFound();
  const passportSoon = c.passportExpiry && c.passportExpiry.getTime() - Date.now() < 182 * 864e5;

  return (
    <>
      <PageHeader title={c.fullName} sub={<>{c.phone}{c.username ? ` · portal login: ${c.username}` : " · no portal login yet"}</>}>
        {can(u, "customers.edit") && <SignInLinkDialog customerId={c.id} name={c.fullName} phone={c.phone} email={c.email} username={c.username} autoOpen={sp.share === "1"} />}
        {can(u, "customers.edit") && (
          <Dialog trigger={c.username ? "Reset portal password" : "Create portal login"} triggerClass="btn-secondary" width={520} title={c.username ? "Reset portal password" : "Create portal login"}
            sub="The customer signs in on the website with this username and must choose a new password the first time.">
            <ActionForm action={setLogin}>
              <input type="hidden" name="id" value={c.id} />
              <DialogBody>
                <label className="block"><span className="label-sm">Username</span><CheckedInput kind="username" name="username" required defaultValue={c.username ?? (c.email?.split("@")[0] ?? "").toLowerCase()} /></label>
                <label className="block"><span className="label-sm">Temporary password</span><input name="password" required minLength={8} defaultValue={generatePassword()} autoComplete="off" className="input font-mono" placeholder="At least 8 characters" /></label>
                <label className="flex items-center gap-2.5 text-body text-ink"><Check name="sendEmail" defaultChecked={!!c.email} /> Email the details to {c.email ?? "the customer (no email on file)"}</label>
              </DialogBody>
              <DialogFooter><DialogClose /><Submit className="btn-dialog-primary">Save login</Submit></DialogFooter>
            </ActionForm>
          </Dialog>
        )}
      </PageHeader>
      {passportSoon && <div className="mb-4 rounded-md bg-amber-50 px-4 py-3 text-body text-amber-800">Passport expires {fmtDate(c.passportExpiry)} — less than 6 months away. Most countries will refuse it.</div>}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <div className="card">
            <h2 className="border-b border-slate-200 px-4 py-3 text-heading font-semibold">Applications</h2>
            {c.applications.map((a) => (
              <div key={a.id} className="border-b border-slate-100 px-4 py-3 last:border-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={`/applications/${a.id}`} className="text-body font-medium hover:text-brand">{a.visaType.country.name} · {a.visaType.name}</Link>
                  <AppBadge a={a} />
                  {a.outcome && <Badge t={a.outcome === "APPROVED" ? "green" : "red"}>{a.outcome.toLowerCase()}</Badge>}
                  <span className="text-small text-ink-3">travel {fmtDate(a.travelDate)}</span>
                </div>
                {a.documents.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {a.documents.map((d) => (
                      <a key={d.id} href={`/api/files/${d.files[0].id}`} target="_blank" className="flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-small hover:border-brand">
                        📄 {d.name} <DocBadge s={d.status} />
                      </a>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
        <div className="space-y-4">
          <ActionForm action={save} inline className="card space-y-3 p-4">
            <fieldset disabled={!can(u, "customers.edit")} className="space-y-3">
            <input type="hidden" name="id" value={c.id} />
            <Field label="Full name"><CheckedInput kind="name" label="Full name" name="fullName" required defaultValue={c.fullName} /></Field>
            <Field label="Phone"><PhoneInput required defaultValue={c.phone} /></Field>
            <Field label="Email (portal login)"><CheckedInput kind="email" name="email" defaultValue={c.email ?? ""} placeholder="name@gmail.com" /></Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Passport no."><CheckedInput kind="passport" name="passportNo" maxLength={12} defaultValue={c.passportNo ?? ""} placeholder="e.g. N1234567" /></Field>
              <Field label="Expiry"><CheckedInput kind="expiry" name="passportExpiry" defaultValue={toInputDate(c.passportExpiry)} /></Field>
              <Field label="Nationality"><CheckedInput kind="nationality" name="nationality" maxLength={60} defaultValue={c.nationality ?? ""} /></Field>
              <Field label="Date of birth"><CheckedInput kind="dob" name="dob" max={toInputDate(new Date())} defaultValue={toInputDate(c.dob)} /></Field>
            </div>
            <Field label="Address"><textarea name="address" rows={2} maxLength={300} defaultValue={c.address ?? ""} className="input" /></Field>
            </fieldset>
            {can(u, "customers.edit") ? <div className="flex justify-end"><Submit className="btn-secondary">Save</Submit></div>
              : <p className="text-small text-ink-3">You can view these details but not change them.</p>}
          </ActionForm>
          <Timeline entities={[{ type: "CUSTOMER", id: c.id }]} />
        </div>
      </div>
    </>
  );
}
