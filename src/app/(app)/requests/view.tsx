"use client";

import { Check, CheckCheck, Mail, MessageSquare, Pencil, RefreshCw, Send, Undo2 } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { editDraft, moveRequests, rewriteDraft, sendApproved, type Move } from "@/actions/app";
import { useToast } from "@/components/toast";
import { Bubble, Button, ButtonLink, Notice, PageHead, plural, shortDate, visitDate } from "@/components/ui";
import { emailSubject } from "@/lib/message";
import type { RequestWithPatient, Result } from "@/lib/types";

export type View = "draft" | "approved" | "sent" | "skipped";
const TABS: { view: View; label: string }[] = [
  { view: "draft", label: "To check" }, { view: "approved", label: "Approved" }, { view: "sent", label: "Sent" }, { view: "skipped", label: "Skipped" },
];
const EMPTY: Record<View, [string, string]> = {
  draft: ["Nothing to check", "When you add patients, their messages show up here for you to read."],
  approved: ["Nothing waiting to go", "Messages you approve wait here until you send them."],
  sent: ["Nothing sent yet", "Once you send approved messages, you’ll see them here."],
  skipped: ["Nothing skipped", "Messages you decide not to send are kept here in case you change your mind."],
};

export function RequestsView({ view, requests, practiceName }: { view: View; requests: RequestWithPatient[]; practiceName: string }) {
  const [busy, start] = useTransition();
  const [working, setWorking] = useState<string | null>(null);
  const toast = useToast();
  const list = requests.filter((r) => r.status === view);
  const count = (v: View) => requests.filter((r) => r.status === v).length;
  const standIns = list.filter((r) => r.source === "stand_in").length;
  const sendable = list.filter((r) => !r.patients.do_not_contact);

  const run = <T,>(key: string, job: () => Promise<Result<T>>, done: (r: { message?: string; data?: T }) => string, after?: () => void) => {
    setWorking(key);
    start(async () => {
      try {
        const res = await job();
        toast(res.ok ? done(res) : res.error, !res.ok);
        if (res.ok) after?.();
      } catch {
        toast("The connection dropped. Please try again.", true);
      } finally {
        setWorking(null);
      }
    });
  };
  const move = (ids: string[], m: Move, text: (n: number) => string) => run(ids.length > 1 ? "all" : `${ids[0]}:${m}`, () => moveRequests(ids, m), (r) => text(r.data!.count));
  const send = (ids: string[]) => run(ids.length > 1 ? "all" : `${ids[0]}:send`, () => sendApproved(ids), (r) => `${plural(r.data!.count, "message")} marked as sent.`);

  return (
    <>
      <PageHead title="Messages" sub="Nothing goes out until you approve it.">
        {view === "draft" && list.length > 1 && <Button busy={busy && working === "all"} disabled={busy} onClick={() => move(list.map((r) => r.id), "approve", (n) => `${plural(n, "message")} approved and ready to send.`)}><CheckCheck aria-hidden className="size-5" />Approve all {list.length}</Button>}
        {view === "approved" && sendable.length > 0 && <Button busy={busy && working === "all"} disabled={busy} onClick={() => send(sendable.map((r) => r.id))}><Send aria-hidden className="size-4" />{sendable.length === 1 ? "Send it now" : `Send all ${sendable.length} now`}</Button>}
      </PageHead>

      <nav aria-label="Message status" className="-mx-4 mb-5 overflow-x-auto px-4">
        <ul className="flex w-max gap-1 rounded-xl bg-mint p-1">
          {TABS.map((t) => (
            <li key={t.view}>
              <Link href={t.view === "draft" ? "/requests" : `/requests?view=${t.view}`} scroll={false} aria-current={view === t.view ? "page" : undefined}
                className={`flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 font-semibold sm:px-4 ${view === t.view ? "bg-white text-ink shadow-sm" : "text-brand-dark hover:bg-white/50"}`}>
                {t.label}<span className="nums font-normal">{count(t.view)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <div className="space-y-4">
        {view === "approved" && list.length > 0 && <Notice>This first version pretends to send. Messages are marked as sent, but no text or email leaves the app.</Notice>}
        {view === "draft" && standIns > 0 && <Notice>{plural(standIns, "message")} below {standIns === 1 ? "is a stand-in" : "are stand-ins"}, not written by AI, because the AI was unavailable. You can edit {standIns === 1 ? "it" : "them"} or try Rewrite.</Notice>}

        {!list.length && (
          <div className="card px-6 py-14 text-center">
            <h2 className="text-2xl font-bold">{EMPTY[view][0]}</h2>
            <p className="mx-auto mb-6 mt-2 max-w-md text-muted">{EMPTY[view][1]}</p>
            {view === "draft" && count("approved") > 0
              ? <ButtonLink href="/requests?view=approved">See {plural(count("approved"), "approved message")}</ButtonLink>
              : view === "draft" && <ButtonLink href="/patients">Go to patients</ButtonLink>}
          </div>
        )}
        <ul className="space-y-4">
          {list.map((r) => <Item key={r.id} r={r} practiceName={practiceName} busy={busy} working={working} run={run} move={move} send={send} />)}
        </ul>
      </div>
    </>
  );
}

type ItemProps = {
  r: RequestWithPatient; practiceName: string; busy: boolean; working: string | null;
  run: <T>(key: string, job: () => Promise<Result<T>>, done: (r: { message?: string; data?: T }) => string, after?: () => void) => void;
  move: (ids: string[], m: Move, text: (n: number) => string) => void;
  send: (ids: string[]) => void;
};

function Item({ r, practiceName, busy, working, run, move, send }: ItemProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const [editError, setEditError] = useState("");
  const p = r.patients;
  const Icon = r.channel === "sms" ? MessageSquare : Mail;
  const on = (k: string) => busy && working === `${r.id}:${k}`;
  return (
    <li className="card animate-rise p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold">{p.name}{r.kind === "reminder" && <span className="ml-2 rounded-full bg-star-soft px-2.5 py-0.5 font-sans text-sm font-semibold tracking-normal text-star-ink">Reminder</span>}</h2>
          <p className="flex items-center gap-1.5 text-muted"><Icon aria-hidden className="size-4" />{r.channel === "sms" ? "Text message" : "Email"}, visited {visitDate(p.visit_date)}</p>
        </div>
        <p className="text-sm font-medium text-muted">
          {r.status === "sent" ? `Sent (simulated) ${shortDate(r.sent_at!)}` : r.source === "ai" ? "Written by AI" : <span className="rounded-full bg-star-soft px-2.5 py-1 text-star-ink">Stand-in message, not AI</span>}
        </p>
      </div>

      {draft === null ? <Bubble body={r.body} channel={r.channel} subject={emailSubject(practiceName, r.kind)} /> : (
        <div className="max-w-prose">
          <label htmlFor={`edit-${r.id}`} className="mb-1.5 block font-semibold">Edit the message to {p.name}</label>
          <textarea id={`edit-${r.id}`} autoFocus rows={8} maxLength={1500} className="input py-3 leading-relaxed" value={draft} onChange={(e) => setDraft(e.target.value)} aria-invalid={!!editError} aria-describedby={editError ? `edit-${r.id}-error` : undefined} />
          {editError && <p id={`edit-${r.id}-error`} role="alert" className="mt-1.5 font-medium text-danger">{editError}</p>}
        </div>
      )}
      {p.do_not_contact && r.status !== "sent" && <p className="mt-3 font-medium text-danger">{p.name} asked not to be contacted, so this won’t be sent.</p>}

      <div className="mt-4 flex flex-wrap gap-2">
        {draft !== null ? (
          <>
            <Button key="save" busy={on("save")} disabled={busy} onClick={() => run(`${r.id}:save`, async () => { const res = await editDraft(r.id, draft); setEditError(res.ok ? "" : res.error); return res; }, (x) => x.message!, () => setDraft(null))}>Save changes</Button>
            <Button variant="quiet" disabled={busy} onClick={() => { setDraft(null); setEditError(""); }}>Cancel</Button>
          </>
        ) : r.status === "draft" ? (
          <>
            <Button key="approve" busy={on("approve")} disabled={busy} onClick={() => move([r.id], "approve", () => `Approved. ${p.name}’s message is ready to send.`)}><Check aria-hidden className="size-5" />Approve<span className="sr-only"> message to {p.name}</span></Button>
            <Button variant="secondary" disabled={busy} onClick={() => setDraft(r.body)}><Pencil aria-hidden className="size-4" />Edit<span className="sr-only"> message to {p.name}</span></Button>
            <Button variant="secondary" busy={on("rewrite")} disabled={busy} onClick={() => run(`${r.id}:rewrite`, () => rewriteDraft(r.id), (x) => x.message!)}>{!on("rewrite") && <RefreshCw aria-hidden className="size-4" />}Rewrite<span className="sr-only"> message to {p.name}</span></Button>
            <Button variant="quiet" busy={on("skip")} disabled={busy} onClick={() => move([r.id], "skip", () => `Skipped. ${p.name} won’t get this message.`)}>Skip<span className="sr-only"> message to {p.name}</span></Button>
          </>
        ) : r.status === "approved" ? (
          <>
            {!p.do_not_contact && <Button busy={on("send")} disabled={busy} onClick={() => send([r.id])}>{!on("send") && <Send aria-hidden className="size-4" />}Send now<span className="sr-only"> message to {p.name}</span></Button>}
            <Button variant="quiet" busy={on("unapprove")} disabled={busy} onClick={() => move([r.id], "unapprove", () => "Moved back to To check.")}><Undo2 aria-hidden className="size-4" />Undo approval<span className="sr-only"> message to {p.name}</span></Button>
          </>
        ) : r.status === "skipped" ? (
          <Button variant="secondary" busy={on("restore")} disabled={busy} onClick={() => move([r.id], "restore", () => "Back in To check.")}><Undo2 aria-hidden className="size-4" />Bring back<span className="sr-only"> message to {p.name}</span></Button>
        ) : null}
      </div>
    </li>
  );
}
