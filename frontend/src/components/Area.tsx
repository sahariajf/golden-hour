"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useMe } from "@/lib/hooks";
import { homeOf } from "@/lib/session";
import type { Me } from "@/lib/types";
import { Navbar } from "./Navbar";
import { Sidebar } from "./Sidebar";
import { Loaded } from "./ui/Loaded";

/**
 * The frame of the admin and the bank pages. It sends the wrong people away, also when their access ends
 * while they look. This is only for comfort: the server decides who may see what.
 */
export function Area({ role, children }: { role: Me["role"]; children: React.ReactNode }) {
  const query = useMe();
  const router = useRouter();
  const me = query.data;
  const allowed = me?.role === role && me.access === "ACTIVE";

  useEffect(() => {
    if (me && !allowed) router.replace(homeOf(me));
  }, [me, allowed, router]);

  if (!me || !allowed) {
    return (
      <div className="flex min-h-screen flex-col lg:flex-row">
        <div className="h-44 bg-dusk sm:h-32 lg:h-screen lg:w-[232px] lg:shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="hidden h-(--navbar) bg-dusk lg:block" />
          <main className="p-4 sm:p-8">
            <div className="mx-auto max-w-[1240px]"><Loaded query={me ? {} : query}>{() => null}</Loaded></div>
          </main>
        </div>
      </div>
    );
  }
  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <Sidebar me={me} />
      <div className="min-w-0 flex-1">
        <Navbar me={me} />
        <main className="p-4 pb-20 sm:p-8 sm:pb-20">
          <div className="mx-auto flex max-w-[1240px] flex-col gap-6">{children}</div>
        </main>
      </div>
    </div>
  );
}
