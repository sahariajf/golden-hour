"use client";

import { LogOut } from "lucide-react";
import { useState } from "react";
import { signOut } from "@/lib/session";
import { Button } from "./ui/Button";

export function SignOutButton(props: Pick<React.ComponentProps<typeof Button>, "variant" | "className">) {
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
      <span aria-live="polite">{state === "failed" ? "Failed, try again" : "Sign out"}</span>
    </Button>
  );
}
