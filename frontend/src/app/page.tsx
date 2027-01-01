"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Loaded } from "@/components/ui/Loaded";
import { useMe } from "@/lib/hooks";
import { homeOf } from "@/lib/session";

/** Sends people to the right area. Without a sign-in, useMe sends them to /login. */
export default function Home() {
  const query = useMe();
  const router = useRouter();

  useEffect(() => {
    if (query.data) router.replace(homeOf(query.data));
  }, [query.data, router]);

  return <main className="mx-auto max-w-[1240px] p-4 sm:p-8"><Loaded query={query}>{() => null}</Loaded></main>;
}
