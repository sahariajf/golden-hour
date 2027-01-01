"use client";

import { Building2, FileText, FolderOpen, LayoutDashboard, Megaphone, MessageCircleQuestion, Snowflake, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Me } from "@/lib/types";
import { Logo } from "./Logo";
import { SignOutButton } from "./SignOutButton";

type Item = { href: string; text: string; icon: LucideIcon };

const items: Record<Me["role"], Item[]> = {
  ADMIN: [
    { href: "/admin", text: "Overview", icon: LayoutDashboard },
    { href: "/admin/banks", text: "Banks", icon: Building2 },
    { href: "/admin/cases", text: "Cases", icon: FolderOpen },
    { href: "/admin/answers", text: "Questions", icon: MessageCircleQuestion },
  ],
  OFFICER: [
    { href: "/bank/cases", text: "Cases", icon: FolderOpen },
    { href: "/bank/freezes", text: "Freezes", icon: Snowflake },
    { href: "/bank/answers", text: "Questions", icon: MessageCircleQuestion },
    { href: "/bank/notices", text: "Notices", icon: Megaphone },
    { href: "/bank/documents", text: "Documents", icon: FileText },
  ],
};

/** On the left on wide screens, and on top on phones. */
export function Sidebar({ me }: { me: Me }) {
  const pathname = usePathname();
  const isHere = (href: string) => pathname === href || (href !== "/admin" && pathname.startsWith(`${href}/`));

  return (
    <header className="flex flex-col gap-4 bg-dusk p-4 text-white lg:sticky lg:top-0 lg:h-screen lg:w-[232px] lg:shrink-0 lg:gap-8 lg:py-6">
      <div className="flex items-center justify-between">
        <Logo />
        <div className="lg:hidden"><SignOutButton variant="onDark" /></div>
      </div>
      <nav aria-label="Main" className="grid grid-cols-2 gap-1 sm:flex lg:flex-col">
        {items[me.role].map(({ href, text, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            aria-current={isHere(href) ? "page" : undefined}
            className={`flex h-12 items-center gap-2 rounded-control px-3 font-medium hover:bg-dusk-raised focus-visible:outline-gold ${isHere(href) ? "bg-dusk-raised text-gold" : ""}`}
          >
            <Icon size={20} aria-hidden />
            {text}
          </Link>
        ))}
      </nav>
      <div className="hidden lg:mt-auto lg:flex lg:flex-col lg:gap-4">
        <div className="px-3">
          <p className="font-medium wrap-break-word">{me.name}</p>
          <p className="text-sm text-white/80">{me.bank ?? "Admin"}</p>
        </div>
        <SignOutButton variant="onDark" className="justify-start" />
      </div>
    </header>
  );
}
