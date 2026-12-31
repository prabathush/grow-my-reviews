"use client";

import { BellRing, FileUp, PenLine, Search, UserPlus } from "lucide-react";
import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { addPatient, addSamplePatients, deletePatient, importPatients, setDoNotContact, setReviewed } from "@/actions/app";
import { useToast } from "@/components/toast";
import { Button, Field, Notice, PageHead, plural, visitDate } from "@/components/ui";
import { useDraftWriter } from "@/components/use-draft-writer";
import { formatPhone, parsePatientCsv, type FieldErrors, type ParsedCsv, type RawPatient } from "@/lib/patient-input";
import type { PatientWithRequests, Result } from "@/lib/types";

function stage(p: PatientWithRequests): [string, string] {
  if (p.do_not_contact) return ["Do not contact", "bg-danger-soft text-danger"];
  if (p.reviewed_at) return ["Reviewed", "bg-brand text-white"];
  const r = p.review_requests.find((x) => x.kind === "reminder") ?? p.review_requests.find((x) => x.kind === "first");
  if (!r) return ["No message yet", "bg-paper text-muted"];
  const what = r.kind === "reminder" ? "Reminder" : "Message";
  return {
    draft: [`${what} to check`, "bg-star-soft text-star-ink"],
    approved: [`${what} approved`, "bg-mint text-brand-dark"],
    sent: [`${what} sent`, "bg-mint text-brand-dark"],
    skipped: [`${what} skipped`, "bg-paper text-muted"],
  }[r.status] as [string, string];
}

const localToday = () => new Date().toLocaleDateString("en-CA");
const blank = (): RawPatient => ({ name: "", phone: "", email: "", visit_date: localToday() });

type Props = { patients: PatientWithRequests[]; missing: string[]; due: string[]; reminderDays: number };

export function PatientsView({ patients, missing, due, reminderDays }: Props) {
  const [query, setQuery] = useState("");
  const [form, setForm] = useState<RawPatient>({ name: "", phone: "", email: "", visit_date: "" });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState("");
  const [csv, setCsv] = useState<(ParsedCsv & { file: string }) | null>(null);
  const [csvOpen, setCsvOpen] = useState(0); // a new key clears the file box each time it opens
  const [busy, start] = useTransition();
  const addBox = useRef<HTMLDialogElement>(null);
  const csvBox = useRef<HTMLDialogElement>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const writer = useDraftWriter();

  const q = query.trim().toLowerCase();
  const digits = q.replace(/\D/g, "");
  const shown = patients.filter((p) => !q || p.name.toLowerCase().includes(q) || p.email?.includes(q) || (digits && p.phone?.includes(digits)));

  const openAdd = () => { setForm(blank()); setErrors({}); setFormError(""); addBox.current?.showModal(); };
  const openCsv = () => { setCsv(null); setCsvOpen((n) => n + 1); csvBox.current?.showModal(); };
  const set = (k: keyof RawPatient) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  const save = (again: boolean) => start(async () => {
    const res = await addPatient(form);
    setErrors((!res.ok && res.errors) || {});
    if (!res.ok) return setFormError(res.errors ? "" : res.error);
    setFormError("");
    if (again) { setForm({ ...blank(), visit_date: form.visit_date }); nameInput.current?.focus(); }
    else addBox.current?.close();
    void writer.run([res.data!.id]);
  });

  const bring = (job: () => Promise<Result<{ ids: string[]; duplicates: number }>>) => start(async () => {
    const res = await job();
    if (!res.ok) return toast(res.error, true);
    csvBox.current?.close();
    if (!res.data!.ids.length) return toast("Everyone in that list was already added.");
    void writer.run(res.data!.ids);
  });

  const act = (job: () => Promise<Result>, done: string) => start(async () => {
    const res = await job();
    toast(res.ok ? done : res.error, !res.ok);
  });

  return (
    <>
      <PageHead title="Patients" sub="Add someone and their message is written for you.">
        <Button variant="secondary" onClick={openCsv}><FileUp aria-hidden className="size-4" />Upload CSV</Button>
        <Button onClick={openAdd}><UserPlus aria-hidden className="size-4" />Add patient</Button>
      </PageHead>

      <div className="mb-5 space-y-3" aria-live="polite">
        {writer.progress ? (
          <div className="card p-4">
            <p className="mb-2 font-semibold">Writing messages, {writer.progress.done} of {writer.progress.total} done</p>
            <div className="h-2 overflow-hidden rounded-full bg-mint"><div className="h-full rounded-full bg-brand transition-[width]" style={{ width: `${Math.max(6, (writer.progress.done / writer.progress.total) * 100)}%` }} /></div>
          </div>
        ) : (
          <>
            {missing.length > 0 && (
              <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
                <p><b>{plural(missing.length, "patient")}</b> {missing.length === 1 ? "has" : "have"} no message yet.</p>
                <Button variant="secondary" onClick={() => writer.run(missing)}><PenLine aria-hidden className="size-4" />Write {missing.length === 1 ? "it" : "them"} now</Button>
              </div>
            )}
            {due.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-star-soft p-4 text-star-ink">
                <p><b>{plural(due.length, "patient")}</b> asked {plural(reminderDays, "day")} or more ago, not marked as reviewed.</p>
                <Button variant="secondary" onClick={() => writer.run(due, "reminder")}><BellRing aria-hidden className="size-4" />Write {plural(due.length, "reminder")}</Button>
              </div>
            )}
          </>
        )}
      </div>

      {patients.length === 0 ? (
        <div className="card px-6 py-14 text-center">
          <h2 className="text-2xl font-bold">Who came in today?</h2>
          <p className="mx-auto mb-6 mt-2 max-w-md text-muted">Add patients one at a time or upload a list. To try the app first, start with five made-up patients.</p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button onClick={openAdd}>Add patient</Button>
            <Button variant="secondary" busy={busy} onClick={() => bring(addSamplePatients)}>Use made-up patients</Button>
          </div>
        </div>
      ) : (
        <>
          <div className="relative mb-4 max-w-sm">
            <Search aria-hidden className="absolute left-3.5 top-3.5 size-4 text-muted" />
            <input type="search" aria-label="Search patients" placeholder="Search by name, phone or email" className="input pl-10" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <ul className="card divide-y divide-line">
            {shown.map((p) => {
              const [label, style] = stage(p);
              return (
                <li key={p.id} className="grid gap-x-4 gap-y-2 p-4 sm:grid-cols-[1.4fr_1fr_auto] sm:items-center sm:px-5">
                  <div className="min-w-0">
                    <p className="font-bold">{p.name}</p>
                    <p className="truncate text-muted">{p.phone ? formatPhone(p.phone) : p.email}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 sm:block">
                    <span className={`inline-block rounded-full px-2.5 py-0.5 text-sm font-semibold ${style}`}>{label}</span>
                    <p className="text-sm text-muted sm:mt-1">Visited {visitDate(p.visit_date)}</p>
                  </div>
                  <details className="relative justify-self-start sm:justify-self-end">
                    <summary className="flex min-h-11 list-none items-center rounded-xl px-3 font-semibold text-brand hover:bg-mint [&::-webkit-details-marker]:hidden">Update<span className="sr-only"> {p.name}</span></summary>
                    <div className="absolute left-0 z-20 w-60 rounded-xl border border-line bg-white p-1.5 shadow-lg sm:left-auto sm:right-0" onClick={(e) => e.currentTarget.closest("details")?.removeAttribute("open")}>
                      <Button variant="quiet" className="w-full justify-start" disabled={busy} onClick={() => act(() => setReviewed(p.id, !p.reviewed_at), p.reviewed_at ? "Marked as not reviewed." : "Great, marked as reviewed.")}>{p.reviewed_at ? "Not reviewed after all" : "They left a review"}</Button>
                      <Button variant="quiet" className="w-full justify-start" disabled={busy} onClick={() => act(() => setDoNotContact(p.id, !p.do_not_contact), p.do_not_contact ? "They can be contacted again." : "They won’t be contacted.")}>{p.do_not_contact ? "Allow contact again" : "Do not contact"}</Button>
                      <Button variant="danger" className="w-full justify-start" disabled={busy} onClick={() => { if (confirm(`Remove ${p.name} and their messages? This can’t be undone.`)) act(() => deletePatient(p.id), `${p.name} was removed.`); }}>Remove patient</Button>
                    </div>
                  </details>
                </li>
              );
            })}
            {!shown.length && <li className="p-8 text-center text-muted">No patients match “{query}”.</li>}
          </ul>
        </>
      )}

      <dialog ref={addBox} aria-labelledby="add-title" className="m-auto w-[min(30rem,calc(100vw-2rem))] rounded-2xl bg-card p-6 text-ink shadow-2xl">
        <form className="space-y-4" noValidate onSubmit={(e) => { e.preventDefault(); save(false); }}>
          <h2 id="add-title" className="text-2xl font-bold">Add a patient</h2>
          {formError && <Notice tone="danger">{formError}</Notice>}
          <Field id="p-name" label="Name" error={errors.name}>
            <input ref={nameInput} id="p-name" className="input" value={form.name} onChange={set("name")} autoComplete="off" aria-invalid={!!errors.name} aria-describedby="p-name-note" />
          </Field>
          <Field id="p-phone" label="Mobile phone" hint="Add a phone, an email, or both. We text if there’s a phone." error={errors.phone}>
            <input id="p-phone" type="tel" className="input" value={form.phone} onChange={set("phone")} autoComplete="off" placeholder="(555) 555-0123" aria-invalid={!!errors.phone} aria-describedby="p-phone-note" />
          </Field>
          <Field id="p-email" label="Email" error={errors.email}>
            <input id="p-email" type="email" className="input" value={form.email} onChange={set("email")} autoComplete="off" aria-invalid={!!errors.email} aria-describedby="p-email-note" />
          </Field>
          <Field id="p-date" label="Date of visit" error={errors.visit_date}>
            <input id="p-date" type="date" className="input" value={form.visit_date} onChange={set("visit_date")} aria-invalid={!!errors.visit_date} aria-describedby="p-date-note" />
          </Field>
          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <Button variant="quiet" onClick={() => addBox.current?.close()}>Cancel</Button>
            <Button variant="secondary" disabled={busy} onClick={() => save(true)}>Save, add another</Button>
            <Button type="submit" busy={busy}>Save patient</Button>
          </div>
        </form>
      </dialog>

      <dialog ref={csvBox} aria-labelledby="csv-title" className="m-auto w-[min(34rem,calc(100vw-2rem))] rounded-2xl bg-card p-6 text-ink shadow-2xl">
        <div className="space-y-4">
          <h2 id="csv-title" className="text-2xl font-bold">Upload a patient list</h2>
          <p className="text-muted">Use a CSV file with these headings: name, phone, email, visit date. <a href="/sample-patients.csv" download className="font-semibold text-brand underline underline-offset-4">Download a sample</a></p>
          <input key={csvOpen} type="file" accept=".csv,text/csv" aria-label="Choose a CSV file" className="block w-full rounded-xl border border-dashed border-[#8fa39a] p-4 file:mr-4 file:min-h-10 file:rounded-lg file:border-0 file:bg-mint file:px-4 file:font-semibold file:text-brand-dark"
            onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; setCsv(f.size > 1_000_000 ? { rows: [], problems: [], error: "That file is too big. Keep it under 1 MB.", file: f.name } : { ...parsePatientCsv(await f.text()), file: f.name }); }} />
          {csv?.error && <Notice tone="danger">{csv.error}</Notice>}
          {csv && !csv.error && (
            <div className="space-y-2">
              <p><b>{csv.file}</b>: {plural(csv.rows.length, "patient")} ready to add.</p>
              {csv.problems.length > 0 && (
                <div className="max-h-40 overflow-y-auto rounded-xl bg-star-soft px-4 py-3 text-star-ink">
                  <p className="font-semibold">{plural(csv.problems.length, "row")} will be left out:</p>
                  <ul>{csv.problems.map((p) => <li key={p.line}>Row {p.line}: {p.reason}</li>)}</ul>
                </div>
              )}
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="quiet" onClick={() => csvBox.current?.close()}>Cancel</Button>
            <Button busy={busy} disabled={!csv?.rows.length} onClick={() => bring(() => importPatients(csv!.rows))}>{csv?.rows.length ? `Add ${plural(csv.rows.length, "patient")}` : "Add patients"}</Button>
          </div>
        </div>
      </dialog>
      <p className="mt-4 text-sm text-muted">Messages wait for you in <Link href="/requests" className="font-semibold text-brand underline underline-offset-4">Messages</Link>. Nothing is sent from this page.</p>
    </>
  );
}
