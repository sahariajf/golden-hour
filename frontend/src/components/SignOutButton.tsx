"use client";

import { LogOut } from "lucide-react";
import { useState } from "react";
import { signOut } from "@/lib/session";
import { Button } from "./ui/Button";

type Props = Pick<React.ComponentProps<typeof Button>, "variant" | "className"> & {
  /** Only the icon on phones. */
  compact?: boolean;
};

export function SignOutButton({ compact = false, ...props }: Props) {
  const [state, setState] = useState<"ready" | "busy" | "failed">("ready");

  async function leave() {
    setState("busy");
    try {
      await signOut();
    } catch {
      setState("failed");
    }
  }

  return (
    <Button {...props} disabled={state === "busy"} onClick={leave}>
      <LogOut size={20} aria-hidden />
      <span aria-live="polite" className={compact && state !== "failed" ? "max-sm:sr-only" : ""}>{state === "failed" ? "Failed, try again" : "Sign out"}</span>
    </Button>
  );
}
