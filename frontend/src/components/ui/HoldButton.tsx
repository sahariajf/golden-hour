"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "./Button";

const HOLD_MS = 1000;

type Props = { busy: boolean; onConfirm: () => void; children: React.ReactNode };

/** Must be held for a second, with the mouse, a finger, Space or Enter. Letting go earlier cancels it. */
export function HoldButton({ busy, onConfirm, children }: Props) {
  const [holding, setHolding] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  function start() {
    if (holding || busy) return;
    setHolding(true);
    timer.current = setTimeout(() => {
      setHolding(false);
      onConfirm();
    }, HOLD_MS);
  }

  function cancel() {
    clearTimeout(timer.current);
    setHolding(false);
  }

  return (
    <Button
      variant="danger"
      progress={busy ? "busy" : null}
      className="touch-none select-none"
      onPointerDown={(event) => event.button === 0 && start()}
      onPointerUp={cancel}
      onPointerLeave={cancel}
      onPointerCancel={cancel}
      onContextMenu={(event) => event.preventDefault()}
      onBlur={cancel}
      onKeyDown={(event) => {
        if (event.key !== " " && event.key !== "Enter") return;
        event.preventDefault();
        start();
      }}
      onKeyUp={cancel}
      // A screen reader can only click. A click without a pointer has detail 0, and the dialog already asked.
      onClick={(event) => event.detail === 0 && !holding && !busy && onConfirm()}
    >
      <span
        aria-hidden
        className="absolute inset-0 origin-left bg-ink/50 transition-transform ease-linear"
        style={{ transform: `scaleX(${holding ? 1 : 0})`, transitionDuration: `${holding ? HOLD_MS : 200}ms` }}
      />
      <span className="relative">{busy ? "Please wait" : children}</span>
    </Button>
  );
}
