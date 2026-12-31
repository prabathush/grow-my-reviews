"use client";

import { useFormStatus } from "react-dom";
import { signInDemo } from "@/actions/auth";
import { Button } from "./ui";

function Submit({ label, variant }: { label: string; variant: "primary" | "secondary" }) {
  const { pending } = useFormStatus();
  return <Button type="submit" variant={variant} busy={pending} className="w-full">{label}</Button>;
}
export const DemoButton = ({ label = "Open the demo practice", variant = "secondary" as "primary" | "secondary" }) => (
  <form action={signInDemo}><Submit label={label} variant={variant} /></form>
);
