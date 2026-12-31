"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { saveSettings } from "@/actions/app";
import type { Practice, Tone } from "@/lib/types";
import { useToast } from "./toast";
import { Button, Field, Notice } from "./ui";

const SAMPLE = "https://g.page/r/sample-dental-practice/review";
const TONES: { value: Tone; label: string; example: string }[] = [
  { value: "friendly", label: "Friendly", example: "“Hi Maria, thanks so much for coming in!”" },
  { value: "formal", label: "Formal", example: "“Hello Maria, thank you for visiting our practice.”" },
];

export function SettingsForm({ practice, welcome = false }: { practice: Practice; welcome?: boolean }) {
  const [name, setName] = useState(practice.name);
  const [url, setUrl] = useState(practice.review_url ?? "");
  const [tone, setTone] = useState<Tone>(practice.tone);
  const [days, setDays] = useState(String(practice.reminder_days));
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const toast = useToast();
  const router = useRouter();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      const res = await saveSettings({ name, review_url: url, tone, reminder_days: days });
      if (!res.ok) return setError(res.error);
      setError("");
      if (welcome) router.push("/patients");
      else toast(res.message!);
    });
  };

  return (
    <form onSubmit={submit} className="space-y-7">
      {error && <Notice tone="danger">{error}</Notice>}
      {!welcome && (
        <Field id="name" label="Practice name" hint="Used in new messages.">
          <input id="name" className="input" value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} aria-describedby="name-note" />
        </Field>
      )}
      <Field id="url" label="Google review link" hint="In your Google Business Profile, choose “Ask for reviews” and copy the link.">
        <input id="url" type="url" className="input" value={url} onChange={(e) => setUrl(e.target.value)} required placeholder="https://g.page/r/…/review" aria-describedby="url-note" />
      </Field>
      {welcome && !url && (
        <Button variant="quiet" className="-mt-4 px-2" onClick={() => setUrl(SAMPLE)}>Only testing? Use a sample link</Button>
      )}
      <fieldset>
        <legend className="mb-2 font-semibold">How should messages sound?</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {TONES.map((t) => (
            <label key={t.value} className="flex cursor-pointer gap-3 rounded-xl border border-[#8fa39a] bg-white p-4 has-checked:border-brand has-checked:bg-mint has-checked:ring-1 has-checked:ring-brand">
              <input type="radio" name="tone" value={t.value} checked={tone === t.value} onChange={() => setTone(t.value)} className="mt-1 size-4 accent-brand" />
              <span><b className="block">{t.label}</b><span className="text-sm text-muted">{t.example}</span></span>
            </label>
          ))}
        </div>
      </fieldset>
      {!welcome && (
        <Field id="days" label="Suggest a reminder after" hint="Days after the first message. Each patient gets one reminder at most, and you approve it first.">
          <input id="days" type="number" inputMode="numeric" min={1} max={30} className="input max-w-28" value={days} onChange={(e) => setDays(e.target.value)} required aria-describedby="days-note" />
        </Field>
      )}
      <Button type="submit" busy={busy}>{welcome ? "Save and add patients" : "Save settings"}</Button>
    </form>
  );
}
