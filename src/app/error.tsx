"use client";

import { Button } from "@/components/ui";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto max-w-md px-4 py-24 text-center">
      <h1 className="text-2xl font-bold">This page didn’t load</h1>
      <p className="mb-6 mt-2 text-muted">Your patients and messages are safe. Try again in a moment.</p>
      <Button onClick={reset}>Try again</Button>
    </main>
  );
}
