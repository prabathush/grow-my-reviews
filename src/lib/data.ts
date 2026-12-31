import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "./supabase/server";
import type { PatientWithRequests, Practice, RequestWithPatient } from "./types";

export const getPractice = cache(async (): Promise<Practice> => {
  const supabase = await db();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) redirect("/login");
  const { data, error } = await supabase
    .from("practices")
    .select("id, name, review_url, tone, reminder_days")
    .maybeSingle();
  if (error) throw new Error("Could not load the practice");
  // The account was deleted but a cookie survived.
  if (!data) redirect("/signout");
  return data;
});

export const getPatients = cache(async (): Promise<PatientWithRequests[]> => {
  const supabase = await db();
  const { data, error } = await supabase
    .from("patients")
    .select("*, review_requests(*)")
    .order("created_at", { ascending: false })
    .limit(1000);
  if (error) throw new Error("Could not load patients");
  return data;
});

export const getRequests = cache(async (): Promise<RequestWithPatient[]> => {
  const supabase = await db();
  const { data, error } = await supabase
    .from("review_requests")
    .select("*, patients(*)")
    .order("written_at", { ascending: false })
    .limit(1000);
  if (error) throw new Error("Could not load messages");
  return data;
});

export type Counts = { written: number; approved: number; sent: number; waiting: number; ready: number; reviewed: number };

export const getCounts = cache(async (): Promise<Counts> => {
  const supabase = await db();
  const requests = () => supabase.from("review_requests").select("id", { count: "exact", head: true });
  const results = await Promise.all([
    requests(),
    requests().not("approved_at", "is", null),
    requests().eq("status", "sent"),
    requests().eq("status", "draft"),
    requests().eq("status", "approved"),
    supabase.from("patients").select("id", { count: "exact", head: true }).not("reviewed_at", "is", null),
  ]);
  if (results.some((r) => r.error)) throw new Error("Could not load the numbers");
  const [written, approved, sent, waiting, ready, reviewed] = results.map((r) => r.count ?? 0);
  return { written, approved, sent, waiting, ready, reviewed };
});

/** Patients who can be contacted but have no message yet. */
export const withoutMessage = (patients: PatientWithRequests[]) =>
  patients.filter((p) => !p.do_not_contact && !p.reviewed_at && !p.review_requests.some((r) => r.kind === "first"));

/** Sent a request N+ days ago, not marked as reviewed, and never reminded. */
export function dueForReminder(patients: PatientWithRequests[], days: number) {
  const cutoff = Date.now() - days * 864e5;
  return patients.filter((p) => {
    const first = p.review_requests.find((r) => r.kind === "first");
    return (
      !p.do_not_contact &&
      !p.reviewed_at &&
      first?.sent_at &&
      new Date(first.sent_at).getTime() <= cutoff &&
      !p.review_requests.some((r) => r.kind === "reminder")
    );
  });
}
