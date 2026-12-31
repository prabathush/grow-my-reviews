import type { Metadata } from "next";
import { AuthForm } from "../auth-form";

export const metadata: Metadata = { title: "Create an account" };

export default function Signup() {
  return (
    <>
      <h1 className="mb-1 text-3xl font-bold">Set up your practice</h1>
      <p className="mb-6 text-muted">It takes about two minutes.</p>
      <AuthForm mode="signup" />
    </>
  );
}
