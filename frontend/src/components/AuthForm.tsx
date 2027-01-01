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
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError(null);
    try {
      startAgainAt(homeOf(await api<Me>(path, { method: "POST", body })));
    } catch (problem) {
      setError(errorMessage(problem));
      setBusy(false);
    }
  }

  // "post" keeps the password out of the address if someone submits before the page is ready.
  return (
    <form method="post" onSubmit={submit} className="flex flex-col gap-6">
      {children}
      {error && <ErrorState message={error} />}
      <Button type="submit" disabled={busy}>{busy ? "Please wait" : action}</Button>
    </form>
  );
}
