import Papa from "papaparse";
import { z } from "zod";

/** US numbers only. Returns +1XXXXXXXXXX, or null if it isn't a valid-looking US number. */
export function normalizePhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
  return /^[2-9]\d{9}$/.test(digits) ? `+1${digits}` : null;
}

export const formatPhone = (p: string) => p.replace(/^\+1(\d{3})(\d{3})(\d{4})$/, "($1) $2-$3");

/** Accepts 2026-12-30, 12/30/2026 and 12/30/26 (US order). */
export function normalizeDate(raw: string): string | null {
  const s = raw.trim();
  let y: number, m: number, d: number;
  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  const us = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2}|\d{4})$/);
  if (iso) [y, m, d] = [+iso[1], +iso[2], +iso[3]];
  else if (us) [m, d, y] = [+us[1], +us[2], us[3].length === 2 ? 2000 + +us[3] : +us[3]];
  else return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d || y < 2000) return null;
  return date.toISOString().slice(0, 10);
}

export type CleanPatient = { name: string; phone: string | null; email: string | null; visit_date: string };
export type RawPatient = { name: string; phone: string; email: string; visit_date: string };
export type FieldErrors = Partial<Record<"name" | "phone" | "email" | "visit_date", string>>;

export function cleanPatient(raw: RawPatient): { patient: CleanPatient } | { errors: FieldErrors } {
  const errors: FieldErrors = {};
  const name = raw.name.trim().replace(/\s+/g, " ");
  if (!name) errors.name = "Enter the patient’s name.";
  else if (name.length > 100) errors.name = "That name is too long.";

  const phone = raw.phone.trim() ? normalizePhone(raw.phone) : null;
  const email = raw.email.trim().toLowerCase() || null;
  if (raw.phone.trim() && !phone) errors.phone = "Enter a 10-digit US phone number.";
  if (email && !z.email().safeParse(email).success) errors.email = "That email doesn’t look right.";
  if (!raw.phone.trim() && !email) errors.phone = "Add a phone number or an email.";

  const visit_date = normalizeDate(raw.visit_date);
  // One day of slack so US evenings never clash with server time.
  const latest = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
  if (!visit_date) errors.visit_date = "Enter the visit date, like 12/30/2026.";
  else if (visit_date > latest) errors.visit_date = "The visit date is in the future.";

  if (Object.keys(errors).length || !visit_date) return { errors };
  return { patient: { name, phone, email, visit_date } };
}

export const MAX_ROWS = 200;
const HEADERS: Record<keyof RawPatient, string[]> = {
  name: ["name", "patient", "patientname", "fullname"],
  phone: ["phone", "mobile", "cell", "phonenumber", "mobilephone", "cellphone"],
  email: ["email", "emailaddress"],
  visit_date: ["visitdate", "dateofvisit", "date", "lastvisit", "appointmentdate", "visit"],
};

export type ParsedCsv = { rows: RawPatient[]; problems: { line: number; reason: string }[]; error?: string };

export function parsePatientCsv(text: string): ParsedCsv {
  const { data } = Papa.parse<string[]>(text.replace(/^\uFEFF/, "").trim(), { skipEmptyLines: "greedy" });
  if (!data.length) return { rows: [], problems: [], error: "That file is empty." };
  const head = data[0].map((h) => h.toLowerCase().replace(/[^a-z]/g, ""));
  const col = (k: keyof RawPatient) => head.findIndex((h) => HEADERS[k].includes(h));
  const at = { name: col("name"), phone: col("phone"), email: col("email"), visit_date: col("visit_date") };
  const [fn, ln] = [head.indexOf("firstname"), head.indexOf("lastname")];
  if ((at.name < 0 && fn < 0) || at.visit_date < 0 || (at.phone < 0 && at.email < 0)) {
    return { rows: [], problems: [], error: "The first row needs these headings: name, phone, email, visit date." };
  }
  if (data.length - 1 > MAX_ROWS) {
    return { rows: [], problems: [], error: `Please upload up to ${MAX_ROWS} patients at a time.` };
  }
  const rows: RawPatient[] = [];
  const problems: ParsedCsv["problems"] = [];
  data.slice(1).forEach((r, i) => {
    const get = (n: number) => (n >= 0 ? (r[n] ?? "") : "");
    const raw: RawPatient = {
      name: at.name >= 0 ? get(at.name) : `${get(fn)} ${get(ln)}`,
      phone: get(at.phone),
      email: get(at.email),
      visit_date: get(at.visit_date),
    };
    const res = cleanPatient(raw);
    if ("patient" in res) rows.push(raw);
    else problems.push({ line: i + 2, reason: Object.values(res.errors)[0]! });
  });
  return { rows, problems };
}

const GOOGLE_HOSTS = ["google.com", "g.page", "goo.gl", "g.co"];
export function reviewUrlProblem(raw: string): string | null {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== "https:") return "The link should start with https://";
    if (!GOOGLE_HOSTS.some((h) => u.hostname === h || u.hostname.endsWith(`.${h}`)))
      return "That isn’t a Google link. It usually starts with https://g.page/ or https://search.google.com/";
    return raw.trim().length > 500 ? "That link is too long." : null;
  } catch {
    return "Paste the full link, starting with https://";
  }
}
