"use client";

import Link from "next/link";
import { useActionState } from "react";
import { signIn, signUp, type AuthState } from "@/actions/auth";
import { Button, Field, Notice } from "@/components/ui";

export function AuthForm({ mode }: { mode: "signin" | "signup" }) {
  const joining = mode === "signup";
  const [state, action, busy] = useActionState<AuthState, FormData>(joining ? signUp : signIn, {});
  return (
    <form action={action} className="space-y-5">
      {state.error && <Notice tone="danger">{state.error}</Notice>}
      {state.notice && <Notice tone="mint">{state.notice}</Notice>}
      {joining && (
        <Field id="practice" label="Practice name" hint="Patients will see this in every message.">
          <input id="practice" name="practice" className="input" required maxLength={80} autoComplete="organization" defaultValue={state.practice} aria-describedby="practice-note" />
        </Field>
      )}
      <Field id="email" label="Email">
        <input id="email" name="email" type="email" className="input" required autoComplete="email" defaultValue={state.email} />
      </Field>
      <Field id="password" label="Password" hint={joining ? "At least 8 characters." : undefined}>
        <input id="password" name="password" type="password" className="input" required minLength={joining ? 8 : undefined} autoComplete={joining ? "new-password" : "current-password"} aria-describedby={joining ? "password-note" : undefined} />
      </Field>
      <Button type="submit" busy={busy} className="w-full">{joining ? "Create account" : "Sign in"}</Button>
      <p className="text-center text-muted">
        {joining ? "Already have an account? " : "New here? "}
        <Link className="font-semibold text-brand underline underline-offset-4" href={joining ? "/login" : "/signup"}>{joining ? "Sign in" : "Create an account"}</Link>
      </p>
    </form>
  );
}
