"use client";

import { useState, type FormEvent } from "react";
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
