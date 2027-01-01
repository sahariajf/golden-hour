"use client";

import { useId, useState, type FormEvent } from "react";
import { api, errorMessage } from "@/lib/api";
import type { CaseDetail } from "@/lib/types";
import { Button } from "./ui/Button";
import { Dialog } from "./ui/Dialog";
import { ErrorState } from "./ui/ErrorState";
import { TextAreaField } from "./ui/Field";

type Props = { item: CaseDetail; onSaved: (item: CaseDetail) => unknown; onClose: () => void };

/** An officer says which decision was wrong, and why. */
export function CorrectionForm({ item, onSaved, onClose }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hintId = useId();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const { about, account } = item.decisions[Number(form.get("decision"))];
    setBusy(true);
    setError(null);
    try {
      onSaved(await api<CaseDetail>(`/cases/${item.id}/corrections`, { method: "POST", body: { about, account: account ?? undefined, reason: form.get("reason") } }));
      onClose();
    } catch (problem) {
      setError(errorMessage(problem));
      setBusy(false);
    }
  }

  return (
    <Dialog title="Which decision is wrong?" onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-6">
        <fieldset className="flex flex-col gap-2">
          <legend className="sr-only">Decision</legend>
          {item.decisions.map((decision, index) => (
            <label key={decision.text} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-control border border-field px-3 py-2 has-checked:border-primary has-checked:bg-page">
              <input type="radio" name="decision" value={index} defaultChecked={item.decisions.length === 1} required className="size-5 shrink-0 accent-primary" />
              {decision.text}
            </label>
          ))}
        </fieldset>
        <div className="flex flex-col gap-2">
          <TextAreaField label="Why is it wrong?" name="reason" minLength={10} maxLength={1000} aria-describedby={hintId} required />
          <p id={hintId} className="text-sm text-muted">
            Write what you know and we couldn&apos;t see. The AI uses it in similar cases of your bank{item.state === "CLOSED" ? "" : ", and looks at this case again now"}.
          </p>
        </div>
        {error && <ErrorState message={error} />}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" progress={busy ? "busy" : null}>{busy ? "Please wait" : "Save correction"}</Button>
        </div>
      </form>
    </Dialog>
  );
}
