// Runs the real migration in an in-memory Postgres and attacks it as a signed-in practice.
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
const pg = new PGlite();

/** Runs one statement exactly as Supabase's API would for this user. */
const as = <T = Record<string, unknown>>(user: string | null, sql: string, args: unknown[] = []) =>
  pg.transaction(async (tx) => {
    const role = user ? "authenticated" : "anon";
    await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: user, role })]);
    await tx.exec(`set local role ${role}`);
    return (await tx.query<T>(sql, args)).rows;
  });
const practiceOf = async (u: string) => (await as<{ id: string }>(u, "select id from practices"))[0].id;
const addPatient = async (u: string, name: string) =>
  (await as<{ id: string }>(u, "insert into patients (practice_id, name, email, visit_date) values ($1, $2, $3, '2026-12-01') returning id", [await practiceOf(u), name, `${name}@example.com`]))[0].id;
const addDraft = async (u: string, patient: string) =>
  (await as<{ id: string }>(u, "insert into review_requests (practice_id, patient_id, channel, body, source) values ($1, $2, 'email', 'Hi', 'ai') returning id", [await practiceOf(u), patient]))[0].id;
const setStatus = (u: string, id: string, s: string) =>
  as<{ status: string; approved_at: Date | null; sent_at: Date | null }>(u, "update review_requests set status = $2 where id = $1 returning *", [id, s]);

beforeAll(async () => {
  await pg.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; grant usage on schema auth, public to anon, authenticated, service_role;
    create table auth.users (id uuid primary key, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable as $$ select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid $$;
    create function auth.role() returns text language sql stable as $$ select nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role' $$;
  `);
  await pg.exec(readFileSync("supabase/migrations/20261231000000_init.sql", "utf8"));
  await pg.query("insert into auth.users values ($1, $2), ($3, $4)", [A, { practice_name: "Practice A" }, B, { practice_name: "Practice B" }]);
}, 60_000);

describe("each practice sees only its own data", () => {
  it("creates a practice on sign-up, visible only to its owner", async () => {
    expect(await as(A, "select name from practices")).toEqual([{ name: "Practice A" }]);
    expect(await as(B, "select name from practices")).toEqual([{ name: "Practice B" }]);
  });
  it("hides patients and messages from the other practice, for reads and writes", async () => {
    const p = await addPatient(A, "Private");
    const r = await addDraft(A, p);
    expect(await as(B, "select * from patients")).toEqual([]);
    expect(await as(B, "select * from review_requests")).toEqual([]);
    expect(await as(B, "update patients set name = 'x' where id = $1 returning id", [p])).toEqual([]);
    expect(await as(B, "delete from patients where id = $1 returning id", [p])).toEqual([]);
    expect(await setStatus(B, r, "approved")).toEqual([]);
    expect(await as(B, "update practices set name = 'x' where owner_id = $1 returning id", [A])).toEqual([]);
  });
  it("refuses rows planted in another practice", async () => {
    const [a, b] = [await practiceOf(A), await practiceOf(B)];
    const p = await addPatient(A, "Target");
    const insert = "insert into review_requests (practice_id, patient_id, channel, body, source) values ($1, $2, 'sms', 'x', 'ai')";
    await expect(as(B, "insert into patients (practice_id, name, email, visit_date) values ($1, 'x', 'x@x.co', '2026-12-01')", [a])).rejects.toThrow(/row-level security/);
    await expect(as(B, insert, [a, p])).rejects.toThrow(/row-level security/);
    await expect(as(B, insert, [b, p])).rejects.toThrow(/foreign key/);
  });
  it("gives signed-out visitors nothing", async () => {
    for (const t of ["practices", "patients", "review_requests", "ai_usage"])
      await expect(as(null, `select * from ${t}`)).rejects.toThrow(/permission denied/);
  });
});

describe("nothing goes out until the owner approves it", () => {
  it("allows draft, approved, sent, and records the times", async () => {
    const r = await addDraft(A, await addPatient(A, "Happy path"));
    expect((await setStatus(A, r, "approved"))[0].approved_at).not.toBeNull();
    const [sent] = await setStatus(A, r, "sent");
    expect(sent.sent_at).not.toBeNull();
    expect(sent.approved_at).not.toBeNull();
  });
  it("refuses to send a draft or a skipped message", async () => {
    const r = await addDraft(A, await addPatient(A, "Unapproved"));
    await expect(setStatus(A, r, "sent")).rejects.toThrow(/must be approved/);
    await setStatus(A, r, "skipped");
    await expect(setStatus(A, r, "sent")).rejects.toThrow(/must be approved/);
  });
  it("refuses a message inserted as already approved or sent", async () => {
    const p = await addPatient(A, "Sneaky");
    for (const s of ["approved", "sent"])
      await expect(as(A, "insert into review_requests (practice_id, patient_id, channel, body, source, status) values ($1, $2, 'sms', 'x', 'ai', $3)", [await practiceOf(A), p, s])).rejects.toThrow(/start as a draft/);
  });
  it("refuses changes to the wording after approval", async () => {
    const r = await addDraft(A, await addPatient(A, "Edited"));
    await setStatus(A, r, "approved");
    await expect(as(A, "update review_requests set body = 'other' where id = $1", [r])).rejects.toThrow(/Only a draft/);
    await expect(as(A, "update review_requests set body = 'other', status = 'draft' where id = $1", [r])).rejects.toThrow(/Only a draft/);
    await setStatus(A, r, "sent");
    await expect(setStatus(A, r, "draft")).rejects.toThrow(/cannot be changed/);
  });
  it("ignores faked approval times", async () => {
    const r = await addDraft(A, await addPatient(A, "Forged"));
    expect(await as(A, "update review_requests set approved_at = now(), sent_at = now() where id = $1 returning approved_at, sent_at", [r])).toEqual([{ approved_at: null, sent_at: null }]);
  });
  it("never sends to someone who asked not to be contacted", async () => {
    const p = await addPatient(A, "Opted out");
    const r = await addDraft(A, p);
    await setStatus(A, r, "approved");
    await as(A, "update patients set do_not_contact = true where id = $1", [p]);
    await expect(setStatus(A, r, "sent")).rejects.toThrow(/not to be contacted/);
  });
  it("allows one first message per patient", async () => {
    const p = await addPatient(A, "Once");
    await addDraft(A, p);
    await expect(addDraft(A, p)).rejects.toThrow(/unique/);
  });
});

it("stops AI use after the daily cap", async () => {
  await as(B, "select claim_ai_credit()");
  await pg.query("update ai_usage set used = 199");
  expect(await as(B, "select claim_ai_credit() as ok")).toEqual([{ ok: true }]);
  expect(await as(B, "select claim_ai_credit() as ok")).toEqual([{ ok: false }]);
});
