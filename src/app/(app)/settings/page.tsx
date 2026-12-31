import type { Metadata } from "next";
import { SettingsForm } from "@/components/settings-form";
import { PageHead } from "@/components/ui";
import { getPractice } from "@/lib/data";

export const metadata: Metadata = { title: "Settings" };

export default async function Settings() {
  const practice = await getPractice();
  return (
    <div className="max-w-2xl">
      <PageHead title="Settings" />
      <div className="card p-5 sm:p-7"><SettingsForm practice={practice} /></div>
      <section className="mt-8 space-y-2 text-muted">
        <h2 className="text-lg font-bold text-ink">What every message follows</h2>
        <p>It never offers a reward, never asks only for good reviews, and never mentions treatment. Google can remove reviews that break the first two, and the third protects patient privacy.</p>
        <p>The AI is given the patient’s first name and your practice name. It never sees phone numbers, emails or visit dates.</p>
      </section>
    </div>
  );
}
