import { CheckCheck, MessageSquareText, UserPlus } from "lucide-react";
import { DemoButton } from "@/components/demo-button";
import { Bubble, ButtonLink, Logo } from "@/components/ui";

const STEPS = [
  { icon: UserPlus, title: "Add today’s patients", text: "Type a name, a phone or email, and the visit date. Or upload a CSV from your front desk." },
  { icon: MessageSquareText, title: "AI writes each message", text: "Short and warm, in your practice’s name, with your Google review link already in it." },
  { icon: CheckCheck, title: "You approve, then it goes", text: "Read each one or approve them all. Nothing is ever sent without your OK." },
];

export default function Home() {
  const demo = Boolean(process.env.DEMO_EMAIL && process.env.DEMO_PASSWORD);
  return (
    <div className="mx-auto max-w-6xl px-5 sm:px-8">
      <header className="flex items-center justify-between py-5"><Logo /><ButtonLink href="/login" variant="quiet">Sign in</ButtonLink></header>
      <main>
        <section className="grid items-center gap-12 py-12 lg:grid-cols-[1.15fr_1fr] lg:py-20">
          <div>
            <h1 className="text-4xl font-bold leading-[1.08] sm:text-6xl">More Google reviews, without chasing anyone</h1>
            <p className="mt-5 max-w-xl text-lg text-muted">Your patients would happily recommend you. Most just never get asked. Grow My Reviews writes the ask, and you approve it between appointments.</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <ButtonLink href="/signup" className="px-6">Set up your practice</ButtonLink>
              {demo && <DemoButton />}
            </div>
          </div>
          <div className="card p-6 sm:p-8">
            <p className="mb-1 font-bold">Maria Alvarez</p>
            <p className="mb-4 text-sm text-muted">Text message, waiting for your approval</p>
            <Bubble channel="sms" body={"Hi Maria, thank you for coming in to see us at Bright Smiles Dental. If you have a minute, we’d love to hear about your visit.\n\nhttps://g.page/r/bright-smiles/review\n\nReply STOP to opt out."} />
            <p className="mt-5 flex items-center gap-2 font-semibold text-brand"><CheckCheck aria-hidden className="size-5" />You approve it before it goes out</p>
          </div>
        </section>
        <section className="border-t border-line py-14">
          <h2 className="mb-8 text-3xl font-bold">Five minutes at the end of the day</h2>
          <ol className="grid gap-8 md:grid-cols-3">
            {STEPS.map(({ icon: Icon, title, text }) => (
              <li key={title}><Icon aria-hidden className="mb-3 size-7 text-brand" /><h3 className="text-xl font-bold">{title}</h3><p className="mt-1.5 text-muted">{text}</p></li>
            ))}
          </ol>
        </section>
      </main>
      <footer className="border-t border-line py-8 text-sm text-muted">A first version built for a job assignment. Sending is simulated, and all patients shown are made up.</footer>
    </div>
  );
}
