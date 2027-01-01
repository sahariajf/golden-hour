"use client";

import { Play } from "lucide-react";
import { useState, type FormEvent } from "react";
import { api, errorMessage } from "@/lib/api";
import { Button } from "./ui/Button";
import { ErrorState } from "./ui/ErrorState";
import { SelectField } from "./ui/Field";

const PROBLEMS = [
  { id: "test-1", text: "test-1, small" },
  { id: "test-7", text: "test-7, all kinds of messages" },
  { id: "test-8", text: "test-8, difficult" },
];

/** Sends a practice problem of the Test Runner to our real system. */
export function StartRun() {
  const [state, setState] = useState<"busy" | "done" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function start(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = Object.fromEntries(new FormData(event.currentTarget));
    setState("busy");
    setError(null);
    try {
      await api("/admin/practice", { method: "POST", body });
      // The page shows the newest run by itself when its first event is here.
      setState("done");
    } catch (problem) {
      setError(errorMessage(problem));
      setState(null);
    }
  }

  return (
    <form onSubmit={start} className="flex flex-wrap items-end gap-4 rounded-panel border border-line bg-surface p-4 sm:p-6">
      <div className="w-full sm:w-72">
        <SelectField label="Practice problem of the Test Runner" name="problem" defaultValue="test-7">
          {PROBLEMS.map(({ id, text }) => <option key={id} value={id}>{text}</option>)}
        </SelectField>
      </div>
      <Button type="submit" progress={state}>{!state && <Play size={20} aria-hidden />}{state ? "Starting" : "Start a run"}</Button>
      <p className="min-w-0 flex-1 basis-64 text-sm text-muted">Real messages go to our real system, at the speed of the judges. One city minute takes 9 seconds.</p>
      {error && <div className="w-full"><ErrorState message={error} /></div>}
    </form>
  );
}
