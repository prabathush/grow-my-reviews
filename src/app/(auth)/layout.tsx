import Link from "next/link";
import { Bubble, Logo } from "@/components/ui";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div className="flex flex-col px-5 py-6 sm:px-10">
        <Link href="/" className="w-fit rounded-lg"><Logo /></Link>
        <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">{children}</main>
      </div>
      <div className="hidden flex-col justify-center gap-8 bg-brand-dark p-14 text-white lg:flex">
        <h2 className="max-w-md text-4xl font-bold leading-tight">Happy patients mean to leave a review. Then life gets busy.</h2>
        <div className="text-ink"><Bubble channel="sms" body={"Hi Maria, thank you for coming in to see us at Bright Smiles Dental. If you have a minute, we’d love to hear about your visit.\n\nhttps://g.page/r/bright-smiles/review\n\nReply STOP to opt out."} /></div>
        <p className="max-w-sm text-white/85">A short, kind note at the right time. You read it first, every time.</p>
      </div>
    </div>
  );
}
