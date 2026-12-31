import { LogOut } from "lucide-react";
import { redirect } from "next/navigation";
import { signOut } from "@/actions/auth";
import { Nav } from "@/components/nav";
import { Button, Logo } from "@/components/ui";
import { getCounts, getPractice } from "@/lib/data";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const practice = await getPractice();
  if (!practice.review_url) redirect("/welcome");
  const { waiting } = await getCounts();
  return (
    <div className="mx-auto min-h-dvh max-w-7xl lg:grid lg:grid-cols-[15.5rem_1fr]">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:rounded-lg focus:bg-white focus:p-3">Skip to content</a>
      <aside className="flex items-center justify-between px-4 pt-4 lg:sticky lg:top-0 lg:h-dvh lg:flex-col lg:items-stretch lg:justify-start lg:gap-8 lg:border-r lg:border-line lg:p-5">
        <Logo />
        <Nav waiting={waiting} />
        <div className="flex items-center lg:mt-auto lg:block lg:space-y-2">
          <p className="hidden px-3 lg:block"><span className="block text-sm text-muted">Signed in as</span><span className="font-semibold">{practice.name}</span></p>
          <form action={signOut}>
            <Button type="submit" variant="quiet" className="lg:w-full lg:justify-start lg:px-3"><LogOut aria-hidden className="size-4" />Sign out</Button>
          </form>
        </div>
      </aside>
      <main id="main" className="min-w-0 px-4 pb-28 pt-6 sm:px-8 lg:pb-12 lg:pt-10">{children}</main>
    </div>
  );
}
