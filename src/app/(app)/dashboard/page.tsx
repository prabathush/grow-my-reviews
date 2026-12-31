import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink, PageHead, plural, shortDate } from "@/components/ui";
import { dueForReminder, getCounts, getPatients, getPractice, withoutMessage } from "@/lib/data";

export const metadata: Metadata = { title: "Dashboard" };

export default async function Dashboard() {
  const [practice, counts, patients] = await Promise.all([getPractice(), getCounts(), getPatients()]);
  const due = dueForReminder(patients, practice.reminder_days).length;
  const missing = withoutMessage(patients).length;

  const next = !patients.length
    ? { title: "Add your first patients", text: "Type in a few people from today’s schedule, or upload a CSV. We’ll write a message for each one.", href: "/patients", cta: "Add patients" }
    : counts.waiting
      ? { title: `${plural(counts.waiting, "message")} to check`, text: "Nothing goes out until you approve it. Read them one by one, or approve them all at once.", href: "/requests", cta: "Check messages" }
      : counts.ready
        ? { title: `${plural(counts.ready, "message")} ready to send`, text: "You’ve approved these. Send them whenever you like.", href: "/requests?view=approved", cta: "Go to sending" }
        : missing
          ? { title: `${plural(missing, "patient")} without a message`, text: "We can write these for you now.", href: "/patients", cta: "Write messages" }
          : due
            ? { title: `${plural(due, "patient")} could use a reminder`, text: `They were asked ${plural(practice.reminder_days, "day")} or more ago and aren’t marked as reviewed.`, href: "/patients", cta: "See who" }
            : { title: "You’re all caught up", text: "Add today’s patients when the day winds down.", href: "/patients", cta: "Add patients" };

  const steps = [
    { label: "Written", n: counts.written, note: `${counts.waiting} waiting for you` },
    { label: "Approved", n: counts.approved, note: `${counts.ready} ready to send` },
    { label: "Sent", n: counts.sent, note: "Sending is simulated" },
  ];
  const activity = patients
    .flatMap((p) => p.review_requests.flatMap((r) => (r.sent_at ? [{ id: r.id, name: p.name, at: r.sent_at, kind: r.kind }] : [])))
    .sort((a, b) => b.at.localeCompare(a.at)).slice(0, 5);

  return (
    <>
      <PageHead title={practice.name} sub="Your review requests at a glance" />
      <section className="flex flex-wrap items-center justify-between gap-5 rounded-2xl bg-brand-dark p-6 text-white sm:p-8">
        <div className="max-w-xl">
          <h2 className="text-2xl font-bold sm:text-3xl">{next.title}</h2>
          <p className="mt-1.5 text-white/85">{next.text}</p>
        </div>
        <ButtonLink href={next.href} className="bg-star! text-ink! hover:bg-white!">{next.cta}<ArrowRight aria-hidden className="size-4" /></ButtonLink>
      </section>

      <section aria-label="Review requests so far" className="card mt-6 grid grid-cols-3 divide-x divide-line">
        {steps.map((s) => (
          <div key={s.label} className="p-4 sm:p-6">
            <h3 className="font-semibold text-muted">{s.label}</h3>
            <p className="nums my-1 font-display text-4xl font-bold sm:text-5xl">{s.n}</p>
            <div aria-hidden className="my-3 h-2 overflow-hidden rounded-full bg-mint">
              <div className="h-full rounded-full bg-brand" style={{ width: `${counts.written ? (s.n / counts.written) * 100 : 0}%` }} />
            </div>
            <p className="text-sm text-muted">{s.note}</p>
          </div>
        ))}
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <section className="card p-6">
          <h2 className="mb-3 text-xl font-bold">Recently sent</h2>
          {activity.length ? (
            <ul className="divide-y divide-line">
              {activity.map((a) => (
                <li key={a.id} className="flex justify-between gap-4 py-3"><span><b>{a.name}</b> {a.kind === "reminder" && <span className="text-muted">reminder</span>}</span><span className="text-muted">{shortDate(a.at)}</span></li>
              ))}
            </ul>
          ) : <p className="text-muted">Messages you send will show up here.</p>}
        </section>
        <section className="card p-6">
          <h2 className="mb-3 text-xl font-bold">After sending</h2>
          <dl className="space-y-4">
            <div><dt className="text-muted">Marked as reviewed</dt><dd className="nums text-2xl font-bold">{counts.reviewed}</dd></div>
            <div><dt className="text-muted">Due a reminder</dt><dd className="nums text-2xl font-bold">{due}</dd></div>
          </dl>
          <Link href="/patients" className="mt-4 inline-block font-semibold text-brand underline underline-offset-4">Update patients</Link>
          <p className="mt-3 text-sm text-muted">Google doesn’t tell us who left a review, so your team marks it by hand.</p>
        </section>
      </div>
    </>
  );
}
