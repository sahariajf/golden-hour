"use client";

import { useState } from "react";
import { errorMessage } from "@/lib/api";
import { Button } from "./Button";
import { Dialog } from "./Dialog";
import { ErrorState } from "./ErrorState";

type Props = { title: string; text: string; action: string; onConfirm: () => Promise<void>; onClose: () => void };

/** Asks before something that locks people out or can't be undone. */
export function ConfirmDialog({ title, text, action, onConfirm, onClose }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      await onConfirm();
      onClose();
    } catch (problem) {
      setError(errorMessage(problem));
      setBusy(false);
    }
  }

  return (
    <Dialog title={title} onClose={onClose}>
      <div className="flex flex-col gap-6">
        <p>{text}</p>
        {error && <ErrorState message={error} />}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant="danger" disabled={busy} onClick={confirm}>{busy ? "Please wait" : action}</Button>
        </div>
      </div>
    </Dialog>
  );
}
