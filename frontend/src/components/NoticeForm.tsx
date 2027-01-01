"use client";

import { useState, type FormEvent } from "react";
import { api, errorMessage } from "@/lib/api";
import type { Notice } from "@/lib/types";
import { Button } from "./ui/Button";
import { Dialog } from "./ui/Dialog";
import { ErrorState } from "./ui/ErrorState";
import { Field, TextAreaField } from "./ui/Field";

type Props = { notice: Notice | null; onSaved: () => Promise<unknown>; onClose: () => void };

/** Adds a notice, or changes the given one. */
export function NoticeForm({ notice, onSaved, onClose }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError(null);
    try {
      await api(notice ? `/notices/${notice.id}` : "/notices", { method: notice ? "PUT" : "POST", body });
      await onSaved();
      onClose();
    } catch (problem) {
      setError(errorMessage(problem));
      setBusy(false);
    }
  }

  return (
    <Dialog title={notice ? "Edit notice" : "Add notice"} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-6">
        <Field label="Title" name="title" defaultValue={notice?.title} required />
        <TextAreaField label="Text" name="text" defaultValue={notice?.text} required />
        {error && <ErrorState message={error} />}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" progress={busy ? "busy" : null}>{busy ? "Please wait" : "Save notice"}</Button>
        </div>
      </form>
    </Dialog>
  );
}
