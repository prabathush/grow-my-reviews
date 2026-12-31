import type { Metadata } from "next";
import { DemoButton } from "@/components/demo-button";
import { Notice } from "@/components/ui";
import { AuthForm } from "../auth-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function Login({ searchParams }: { searchParams: Promise<{ demo?: string }> }) {
  const { demo } = await searchParams;
  const { DEMO_EMAIL, DEMO_PASSWORD } = process.env;
  return (
    <>
      <h1 className="mb-6 text-3xl font-bold">Welcome back</h1>
      {demo === "unavailable" && <div className="mb-5"><Notice tone="danger">The demo practice isn’t available right now. You can still create an account.</Notice></div>}
      <AuthForm mode="signin" />
      {DEMO_EMAIL && DEMO_PASSWORD && (
        <section className="mt-8 space-y-3 rounded-2xl bg-star-soft p-5">
          <h2 className="text-lg font-bold">Just looking around?</h2>
          <p className="text-star-ink">Test login: <b className="break-all">{DEMO_EMAIL}</b> with password <b>{DEMO_PASSWORD}</b>. All patients in it are made up.</p>
          <DemoButton />
        </section>
      )}
    </>
  );
}
