"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { api, errorMessage } from "@/lib/api";
import { homeOf, startAgainAt } from "@/lib/session";
import type { Me } from "@/lib/types";
import { Button } from "./ui/Button";
import { ErrorState } from "./ui/ErrorState";

type Props = { path: "/auth/login" | "/auth/signup"; action: string; children: React.ReactNode };

/** Sends its fields by name, then opens the first page of this person. */
export function AuthForm({ path, action, children }: Props) {
  const [progress, setProgress] = useState<"busy" | "done" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  // Someone who is still signed in doesn't need this form. Not with useMe: it sends everyone else from /signup to /login.
  useEffect(() => {
    const leaveIfSignedIn = () => api<Me>("/auth/me").then((me) => router.replace(homeOf(me)), () => {});
    // "Back" can show this page as it was left, without running the effect again.
    const onReturn = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      setProgress(null);
      leaveIfSignedIn();
    };
    leaveIfSignedIn();
    window.addEventListener("pageshow", onReturn);
    return () => window.removeEventListener("pageshow", onReturn);
  }, [router]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = Object.fromEntries(new FormData(event.currentTarget));
    setProgress("busy");
    setError(null);
    try {
      const me = await api<Me>(path, { method: "POST", body });
      setProgress("done");
      startAgainAt(homeOf(me));
    } catch (problem) {
      setError(errorMessage(problem));
      setProgress(null);
    }
  }

  // "post" keeps the password out of the address if someone submits before the page is ready.
  return (
    <form method="post" onSubmit={submit} className="flex flex-col gap-5">
      {children}
      {error && <ErrorState message={error} />}
      <Button type="submit" variant="dark" progress={progress}>{progress === "busy" ? "Please wait" : progress === "done" ? "Done" : action}</Button>
    </form>
  );
}
