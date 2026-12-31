"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/supabase/server";

export type AuthState = { error?: string; notice?: string; email?: string; practice?: string };

export async function signIn(_: AuthState, form: FormData): Promise<AuthState> {
  const email = String(form.get("email") ?? "").trim();
  const { error } = await (await db()).auth.signInWithPassword({ email, password: String(form.get("password") ?? "") });
  if (error) {
    return {
      email,
      error:
        error.code === "invalid_credentials"
          ? "That email and password don’t match. Check both and try again."
          : error.code === "email_not_confirmed"
            ? "Confirm your email first. We sent you a link when you signed up."
            : "We couldn’t sign you in just now. Please try again.",
    };
  }
  redirect("/dashboard");
}

export async function signUp(_: AuthState, form: FormData): Promise<AuthState> {
  const practice = String(form.get("practice") ?? "").trim();
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  const back = { practice, email };
  if (!practice || practice.length > 80) return { ...back, error: "Enter your practice name (up to 80 characters)." };
  if (!z.email().safeParse(email).success) return { ...back, error: "That email doesn’t look right." };
  if (password.length < 8) return { ...back, error: "Use a password with at least 8 characters." };

  const { data, error } = await (await db()).auth.signUp({ email, password, options: { data: { practice_name: practice } } });
  if (error) {
    return {
      ...back,
      error:
        error.code === "user_already_exists"
          ? "There’s already an account with that email. Try signing in."
          : error.code === "weak_password"
            ? "That password is too easy to guess. Try a longer one."
            : "We couldn’t create the account just now. Please try again.",
    };
  }
  if (!data.session) return { ...back, notice: "Check your email for a link to confirm your account, then sign in." };
  redirect("/welcome");
}

export async function signInDemo(): Promise<void> {
  const { DEMO_EMAIL: email, DEMO_PASSWORD: password } = process.env;
  if (!email || !password) redirect("/login");
  const { error } = await (await db()).auth.signInWithPassword({ email, password });
  redirect(error ? "/login?demo=unavailable" : "/dashboard");
}

export async function signOut() {
  await (await db()).auth.signOut({ scope: "local" });
  redirect("/login");
}
