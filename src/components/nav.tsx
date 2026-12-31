"use client";

import { LayoutDashboard, MessageSquareText, Settings, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/patients", label: "Patients", icon: Users },
  { href: "/requests", label: "Messages", icon: MessageSquareText },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function Nav({ waiting }: { waiting: number }) {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-card pb-[env(safe-area-inset-bottom)] lg:static lg:border-0 lg:bg-transparent">
      <ul className="flex lg:flex-col lg:gap-1">
        {ITEMS.map(({ href, label, icon: Icon }) => {
          const on = path.startsWith(href);
          return (
            <li key={href} className="flex-1">
              <Link href={href} aria-current={on ? "page" : undefined}
                className={`relative flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-semibold transition-colors lg:min-h-11 lg:flex-row lg:justify-start lg:gap-3 lg:rounded-xl lg:px-3 lg:text-base ${on ? "text-brand lg:bg-mint" : "text-muted hover:text-ink lg:hover:bg-mint/60"}`}>
                <Icon aria-hidden className="size-5" />
                {label}
                {href === "/requests" && waiting > 0 && (
                  <span className="nums absolute left-1/2 top-1.5 ml-2 rounded-full bg-star px-1.5 text-xs font-bold leading-5 text-ink lg:static lg:ml-auto lg:px-2">
                    {waiting}<span className="sr-only"> waiting for approval</span>
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
