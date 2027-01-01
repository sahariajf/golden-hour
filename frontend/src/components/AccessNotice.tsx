"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { useMe } from "@/lib/hooks";
import { homeOf } from "@/lib/session";
import { Logo } from "./Logo";
import { SignOutButton } from "./SignOutButton";

/** For people who must wait. It asks again every 5 seconds and lets them in when that changes. */
export function AccessNotice({ title, children }: { title: string; children: React.ReactNode }) {
  const { data: me } = useMe();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (me && homeOf(me) !== pathname) router.replace(homeOf(me));
  }, [me, pathname, router]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-dusk p-4">
      <div className="flex w-full max-w-lg flex-col gap-8">
        <Logo />
        <div className="flex flex-col gap-4 rounded-hero bg-surface p-6 sm:p-8">
          <h1 className="text-[28px] font-bold">{title}</h1>
          <p className="text-muted">{children}</p>
          <div className="pt-2"><SignOutButton variant="secondary" /></div>
        </div>
      </div>
    </main>
  );
}
