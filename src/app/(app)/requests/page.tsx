import type { Metadata } from "next";
import { getPractice, getRequests } from "@/lib/data";
import { RequestsView, type View } from "./view";

export const metadata: Metadata = { title: "Messages" };
export const maxDuration = 60;

export default async function Requests({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const [{ view }, practice, requests] = await Promise.all([searchParams, getPractice(), getRequests()]);
  const v: View = view === "approved" || view === "sent" || view === "skipped" ? view : "draft";
  return <RequestsView view={v} requests={requests} practiceName={practice.name} />;
}
