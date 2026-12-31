import { LoaderCircle, Star } from "lucide-react";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

const VARIANTS = {
  primary: "bg-brand text-white hover:bg-brand-dark",
  secondary: "border border-[#8fa39a] bg-white text-ink hover:bg-mint",
  quiet: "text-brand hover:bg-mint",
  danger: "text-danger hover:bg-danger-soft",
};
type Look = { variant?: keyof typeof VARIANTS; className?: string };
const look = ({ variant = "primary", className = "" }: Look) =>
  `inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 font-semibold transition-colors duration-150 disabled:opacity-60 ${VARIANTS[variant]} ${className}`;

export function Button({ variant, className, busy, children, disabled, type = "button", ...rest }: ComponentProps<"button"> & Look & { busy?: boolean }) {
  return (
    <button type={type} disabled={disabled || busy} aria-busy={busy || undefined} className={look({ variant, className })} {...rest}>
      {busy && <LoaderCircle aria-hidden className="size-4 animate-spin" />}
      {children}
    </button>
  );
}

export const ButtonLink = ({ variant, className, ...rest }: ComponentProps<typeof Link> & Look) => (
  <Link className={look({ variant, className: className as string })} {...rest} />
);

export function Logo() {
  return (
    <span className="flex items-center gap-2.5 font-display text-lg font-bold tracking-tight">
      <span className="grid size-8 place-items-center rounded-[10px] bg-brand"><Star aria-hidden className="size-4.5 fill-star text-star" /></span>
      Grow My Reviews
    </span>
  );
}

export function Field({ label, hint, error, id, children }: { label: string; hint?: ReactNode; error?: string; id: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block font-semibold">{label}</label>
      {children}
      {error ? <p id={`${id}-note`} className="text-sm font-medium text-danger">{error}</p>
        : hint ? <p id={`${id}-note`} className="text-sm text-muted">{hint}</p> : null}
    </div>
  );
}

export function PageHead({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-3xl font-bold">{title}</h1>
        {sub && <p className="mt-1 text-muted">{sub}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </header>
  );
}

export function Notice({ tone = "star", children }: { tone?: "star" | "danger" | "mint"; children: ReactNode }) {
  const c = { star: "bg-star-soft text-star-ink", danger: "bg-danger-soft text-danger", mint: "bg-mint text-brand-dark" }[tone];
  return <div role={tone === "danger" ? "alert" : undefined} className={`rounded-xl px-4 py-3 text-[0.95rem] font-medium ${c}`}>{children}</div>;
}

/** The patient's view of the message: what the owner approves is exactly what goes out. */
export function Bubble({ body, channel, subject }: { body: string; channel: "sms" | "email"; subject?: string }) {
  const parts = body.split(/(https:\/\/\S+)/g);
  return (
    <div className={`w-fit max-w-prose whitespace-pre-wrap break-words bg-mint px-4 py-3 leading-relaxed ${channel === "sms" ? "rounded-2xl rounded-bl-md" : "rounded-lg"}`}>
      {channel === "email" && <p className="mb-2 border-b border-brand/20 pb-2 font-semibold">{subject}</p>}
      {parts.map((p, i) => i % 2 ? <span key={i} className="break-all text-brand underline underline-offset-2">{p}</span> : p)}
    </div>
  );
}

const day = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" });
const plain = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
export const shortDate = (iso: string) => day.format(new Date(iso));
export const visitDate = (d: string) => plain.format(new Date(`${d}T00:00:00Z`));
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
