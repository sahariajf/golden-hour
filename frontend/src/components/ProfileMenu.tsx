"use client";

import { UserRound } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import type { Me } from "@/lib/types";

/** Shows who is signed in. Only for looking: a profile can't be changed here. The card hangs from the nearest `relative` box. */
export function ProfileMenu({ me }: { me: Me }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const onPointer = ({ target }: PointerEvent) => {
      if (!box.current?.contains(target as Node)) setOpen(false);
    };
    const onKey = ({ key }: KeyboardEvent) => {
      if (key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={box}>
      <button
        ref={button}
        type="button"
        aria-label="Your profile"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        className="flex size-11 cursor-pointer items-center justify-center rounded-full bg-dusk-raised text-gold ring-gold hover:ring-2 focus-visible:outline-gold aria-expanded:ring-2"
      >
        <UserRound size={22} aria-hidden />
      </button>
      <div
        id={id}
        hidden={!open}
        className="appear absolute top-full right-0 z-10 mt-3 w-72 max-w-[calc(100vw-2rem)] rounded-panel border border-line bg-surface p-4 text-ink shadow-lg"
      >
        <p className="text-lg font-semibold wrap-break-word">{me.name}</p>
        <p className="text-sm wrap-anywhere text-muted">{me.email}</p>
        <p className="mt-3 border-t border-line pt-3">{me.bank ? `Bank officer at ${me.bank}` : "Admin of all five banks"}</p>
      </div>
    </div>
  );
}
