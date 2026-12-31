import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SettingsForm } from "@/components/settings-form";
import { Logo } from "@/components/ui";
import { getPractice } from "@/lib/data";

export const metadata: Metadata = { title: "Set up" };

export default async function Welcome() {
  const practice = await getPractice();
  if (practice.review_url) redirect("/dashboard");
  return (
    <div className="mx-auto max-w-xl px-5 py-6">
      <Logo />
      <main className="py-12">
        <h1 className="text-3xl font-bold">Where should {practice.name} patients leave reviews?</h1>
        <p className="mb-8 mt-2 text-muted">We add this link to every message, so patients land in the right place.</p>
        <SettingsForm practice={practice} welcome />
      </main>
    </div>
  );
}
