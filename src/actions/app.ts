"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { writeMessage } from "@/lib/ai";
import { getPractice } from "@/lib/data";
import { compose, draftProblem, editProblem, standInText } from "@/lib/message";
import {
  cleanPatient, MAX_ROWS, reviewUrlProblem,
  type CleanPatient, type FieldErrors, type RawPatient,
} from "@/lib/patient-input";
import { db } from "@/lib/supabase/server";
import type { Kind, Patient, Practice, Result, Status } from "@/lib/types";

const TRY_AGAIN = "Something went wrong on our side. Please try again.";
const ids = z.array(z.uuid()).min(1).max(1000);
const refresh = () => revalidatePath("/", "layout");
const fail = (error: string) => ({ ok: false as const, error });

/* ---------- Patients ---------- */

export async function addPatient(raw: RawPatient): Promise<Result<{ id: string }> & { errors?: FieldErrors }> {
  await getPractice();
  const res = cleanPatient(raw);
  if ("errors" in res) return { ...fail("Check the highlighted fields."), errors: res.errors };
  const saved = await insertPatients([res.patient]);
  if (!saved) return fail(TRY_AGAIN);
  if (!saved.length) return fail(`${res.patient.name} is already on your list with that phone or email.`);
  refresh();
  return { ok: true, data: { id: saved[0] } };
}

export async function importPatients(rows: RawPatient[]): Promise<Result<{ ids: string[]; duplicates: number }>> {
  await getPractice();
  if (!Array.isArray(rows) || !rows.length || rows.length > MAX_ROWS) return fail(`Upload 1 to ${MAX_ROWS} patients at a time.`);
  // Never trust the browser's checks: clean every row again here.
  const clean = rows.map(cleanPatient).flatMap((r) => ("patient" in r ? [r.patient] : []));
  const saved = await insertPatients(clean);
  if (!saved) return fail(TRY_AGAIN);
  refresh();
  return { ok: true, data: { ids: saved, duplicates: rows.length - saved.length } };
}

/** Skips patients already on the list. Returns the new ids, or null on a real failure. */
async function insertPatients(list: CleanPatient[]): Promise<string[] | null> {
  const [supabase, practice] = [await db(), await getPractice()];
  const row = (p: CleanPatient) => ({ ...p, practice_id: practice.id });
  const all = await supabase.from("patients").insert(list.map(row)).select("id");
  if (!all.error) return all.data.map((d) => d.id);
  if (all.error.code !== "23505") return null;
  const out: string[] = [];
  for (const p of list) {
    const one = await supabase.from("patients").insert(row(p)).select("id").single();
    if (one.data) out.push(one.data.id);
    else if (one.error?.code !== "23505") return null;
  }
  return out;
}

const SAMPLES = [
  ["Maria Alvarez", "(555) 555-0142", "", 1],
  ["James Whitfield", "", "james.whitfield@example.com", 1],
  ["Priya Raman", "(555) 555-0178", "", 2],
  ["Tom Becker", "(555) 555-0116", "", 3],
  ["Denise Okafor", "", "denise.okafor@example.com", 4],
] as const;

export async function addSamplePatients(): Promise<Result<{ ids: string[]; duplicates: number }>> {
  return importPatients(
    SAMPLES.map(([name, phone, email, ago]) => ({
      name, phone, email, visit_date: new Date(Date.now() - ago * 864e5).toISOString().slice(0, 10),
    })),
  );
}

export async function setReviewed(patientId: string, reviewed: boolean): Promise<Result> {
  return patchPatient(patientId, { reviewed_at: reviewed ? new Date().toISOString() : null });
}

export async function setDoNotContact(patientId: string, value: boolean): Promise<Result> {
  return patchPatient(patientId, { do_not_contact: value });
}

async function patchPatient(id: string, patch: Partial<Patient>): Promise<Result> {
  if (!z.uuid().safeParse(id).success) return fail(TRY_AGAIN);
  const { data, error } = await (await db()).from("patients").update(patch).eq("id", id).select("id");
  if (error || !data.length) return fail(TRY_AGAIN);
  refresh();
  return { ok: true };
}

export async function deletePatient(id: string): Promise<Result> {
  if (!z.uuid().safeParse(id).success) return fail(TRY_AGAIN);
  const { data, error } = await (await db()).from("patients").delete().eq("id", id).select("id");
  if (error || !data.length) return fail(TRY_AGAIN);
  refresh();
  return { ok: true };
}

/* ---------- Messages ---------- */

const channelFor = (p: Pick<Patient, "phone">) => (p.phone ? ("sms" as const) : ("email" as const));

async function write(practice: Practice, p: Patient, kind: Kind, seed: number) {
  const input = { patientName: p.name, practice: practice.name, tone: practice.tone, kind, channel: channelFor(p), seed };
  const { data: allowed } = await (await db()).rpc("claim_ai_credit");
  const written = allowed
    ? await writeMessage(input)
    : { text: standInText(p.name, practice.name, practice.tone, kind), source: "stand_in" as const };
  return { body: compose(written.text, practice.review_url!, input.channel), channel: input.channel, source: written.source };
}

/** The browser calls this in small batches, so long lists show progress and never time out. */
export async function writeDrafts(patientIds: string[], kind: Kind): Promise<Result<{ written: number; standIns: number }>> {
  const parsed = z.array(z.uuid()).min(1).max(5).safeParse(patientIds);
  if (!parsed.success || !["first", "reminder"].includes(kind)) return fail(TRY_AGAIN);
  const practice = await getPractice();
  if (!practice.review_url) return fail("Add your Google review link in Settings first.");
  const supabase = await db();
  const { data: patients, error } = await supabase
    .from("patients").select("*, review_requests(kind, status)").in("id", parsed.data).eq("do_not_contact", false);
  if (error) return fail(TRY_AGAIN);

  type Row = Patient & { review_requests: { kind: Kind; status: Status }[] };
  const todo = (patients as Row[]).filter((p) => {
    if (p.review_requests.some((r) => r.kind === kind)) return false;
    return kind === "first" || (!p.reviewed_at && p.review_requests.some((r) => r.kind === "first" && r.status === "sent"));
  });
  const drafts = await Promise.all(
    todo.map(async (p, i) => ({
      practice_id: practice.id, patient_id: p.id, kind, ...(await write(practice, p, kind, i + p.name.length)),
    })),
  );
  if (drafts.length) {
    const { error: saveError } = await supabase
      .from("review_requests").upsert(drafts, { onConflict: "patient_id,kind", ignoreDuplicates: true });
    if (saveError) return fail(TRY_AGAIN);
  }
  refresh();
  return { ok: true, data: { written: drafts.length, standIns: drafts.filter((d) => d.source === "stand_in").length } };
}

export async function rewriteDraft(id: string): Promise<Result> {
  if (!z.uuid().safeParse(id).success) return fail(TRY_AGAIN);
  const practice = await getPractice();
  if (!practice.review_url) return fail("Add your Google review link in Settings first.");
  const supabase = await db();
  const { data: r } = await supabase
    .from("review_requests").select("kind, patients(*)").eq("id", id).eq("status", "draft").maybeSingle();
  if (!r) return fail("Only a message waiting for approval can be rewritten.");
  const patch = await write(practice, r.patients as unknown as Patient, r.kind, Math.floor(Math.random() * 1000));
  const { data, error } = await supabase
    .from("review_requests").update(patch).eq("id", id).eq("status", "draft").select("id");
  if (error || !data.length) return fail(TRY_AGAIN);
  refresh();
  return { ok: true, message: patch.source === "ai" ? "New version ready." : "The AI was unavailable, so this is a stand-in message." };
}

export async function editDraft(id: string, body: string): Promise<Result> {
  if (!z.uuid().safeParse(id).success || typeof body !== "string") return fail(TRY_AGAIN);
  const practice = await getPractice();
  const problem = editProblem(body, practice.review_url ?? "");
  if (problem) return fail(problem);
  const { data, error } = await (await db())
    .from("review_requests").update({ body: body.trim() }).eq("id", id).eq("status", "draft").select("id");
  if (error || !data.length) return fail("This message can’t be edited any more.");
  refresh();
  return { ok: true, message: "Message saved." };
}

const MOVES = { approve: ["draft", "approved"], unapprove: ["approved", "draft"], skip: ["draft", "skipped"], restore: ["skipped", "draft"] } as const;
export type Move = keyof typeof MOVES;

export async function moveRequests(requestIds: string[], move: Move): Promise<Result<{ count: number }>> {
  const parsed = ids.safeParse(requestIds);
  if (!parsed.success || !Object.hasOwn(MOVES, move)) return fail(TRY_AGAIN);
  const [from, to] = MOVES[move];
  return setStatus(parsed.data, from, to);
}

/**
 * Pretend sending: marks approved messages as sent. A real SMS or email provider would be called here.
 * The database refuses this for anything that isn't approved.
 */
export async function sendApproved(requestIds: string[]): Promise<Result<{ count: number }>> {
  const parsed = ids.safeParse(requestIds);
  if (!parsed.success) return fail(TRY_AGAIN);
  const { data: ok, error } = await (await db())
    .from("review_requests").select("id, patients!inner(do_not_contact)")
    .eq("status", "approved").eq("patients.do_not_contact", false).limit(1000);
  if (error) return fail(TRY_AGAIN);
  const wanted = new Set(parsed.data);
  const sendable = ok.map((r) => r.id).filter((id) => wanted.has(id));
  if (!sendable.length) return fail("Nothing to send. Approve a message first.");
  return setStatus(sendable, "approved", "sent");
}

async function setStatus(list: string[], from: Status, to: Status): Promise<Result<{ count: number }>> {
  const supabase = await db();
  let count = 0;
  // Chunked so a long list of ids never makes the request URL too long.
  for (let i = 0; i < list.length; i += 100) {
    const { data, error } = await supabase
      .from("review_requests").update({ status: to }).in("id", list.slice(i, i + 100)).eq("status", from).select("id");
    if (error) return fail(TRY_AGAIN);
    count += data.length;
  }
  refresh();
  return count ? { ok: true, data: { count } } : fail("That message has already changed. The list is now up to date.");
}

/* ---------- Settings ---------- */

const Settings = z.object({
  name: z.string().trim().min(1, "Enter your practice name.").max(80, "Keep the name under 80 characters."),
  review_url: z.string().trim(),
  tone: z.enum(["friendly", "formal"]),
  reminder_days: z.coerce.number().int().min(1, "Choose 1 to 30 days.").max(30, "Choose 1 to 30 days."),
});

export async function saveSettings(input: z.input<typeof Settings>): Promise<Result> {
  const practice = await getPractice();
  const parsed = Settings.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const s = parsed.data;
  const urlProblem = reviewUrlProblem(s.review_url);
  if (urlProblem) return fail(urlProblem);
  // The practice name goes into every message, so it must pass the same rules.
  if (draftProblem(`${s.name}.`, "email")?.includes("link")) return fail("The practice name can’t contain a link.");
  const supabase = await db();
  const { error } = await supabase.from("practices").update(s).eq("id", practice.id);
  if (error) return fail(TRY_AGAIN);

  // Drafts still waiting should point at the new link.
  if (practice.review_url && practice.review_url !== s.review_url) {
    const { data } = await supabase.from("review_requests").select("id, body").eq("status", "draft");
    for (const d of data ?? []) {
      await supabase.from("review_requests").update({ body: d.body.replaceAll(practice.review_url, s.review_url) }).eq("id", d.id);
    }
  }
  refresh();
  return { ok: true, message: "Settings saved." };
}
