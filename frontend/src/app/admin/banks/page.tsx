"use client";

import { useState } from "react";
import { PageTitle } from "@/components/PageTitle";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ErrorState } from "@/components/ui/ErrorState";
import { Loaded } from "@/components/ui/Loaded";
import { Panel } from "@/components/ui/Panel";
import { api, errorMessage } from "@/lib/api";
import { useList } from "@/lib/hooks";
import { ACCESS } from "@/lib/labels";
import type { AdminBank } from "@/lib/types";

const waitingIn = (bank: AdminBank) => bank.officers.filter((o) => o.access === "PENDING").length;

export default function BanksPage() {
  const query = useList<AdminBank>("/admin/banks");
  const [suspending, setSuspending] = useState<AdminBank | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function post(path: string) {
    await api(path, { method: "POST" });
    await query.mutate();
  }

  async function run(path: string) {
    setBusy(path);
    setError(null);
    try {
      await post(path);
    } catch (problem) {
      setError(errorMessage(problem));
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <PageTitle title="Banks" />
      {error && <ErrorState message={error} />}
      <Loaded query={query} shape="cards" isEmpty={({ items }) => items.length === 0} empty="No banks yet. The five banks appear here when the server is ready.">
        {({ items }) => (
          <>
            <p className="text-muted">Officers waiting for approval: {items.reduce((sum, bank) => sum + waitingIn(bank), 0)}</p>
            {items.map((bank) => {
              const restore = `/admin/banks/${bank.id}/restore`;
              return (
                <Panel key={bank.id} className="genie">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex flex-wrap items-center gap-3">
                      <h2 className="text-xl font-semibold">{bank.name}</h2>
                      {bank.suspended ? <Badge tone="lost">Paused</Badge> : <Badge tone="good">Active</Badge>}
                      {waitingIn(bank) > 0 && <Badge tone="urgent">{waitingIn(bank)} waiting</Badge>}
                    </div>
                    {bank.suspended
                      ? <Button variant="secondary" progress={busy === restore ? "busy" : null} onClick={() => run(restore)}>Restore {bank.id}</Button>
                      : <Button variant="secondary" onClick={() => setSuspending(bank)}>Suspend {bank.id}</Button>}
                  </div>
                  {bank.officers.length === 0 && <p className="mt-4 text-muted">No officers yet. They appear here when they request access.</p>}
                  <ul className="mt-2 divide-y divide-line">
                    {bank.officers.map((officer) => {
                      const approve = `/admin/officers/${officer.id}/approve`;
                      return (
                        <li key={officer.id} className="flex min-h-14 flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
                          <div className="min-w-0">
                            <p className="font-medium wrap-break-word">{officer.name}</p>
                            <p className="text-sm wrap-break-word text-muted">{officer.email}</p>
                          </div>
                          {officer.access === "PENDING"
                            ? <Button progress={busy === approve ? "busy" : null} aria-label={`Approve ${officer.name}`} onClick={() => run(approve)}>Approve</Button>
                            : <Badge tone={ACCESS[officer.access].tone}>{ACCESS[officer.access].text}</Badge>}
                        </li>
                      );
                    })}
                  </ul>
                </Panel>
              );
            })}
          </>
        )}
      </Loaded>
      {suspending && (
        <ConfirmDialog
          title={`Suspend ${suspending.name}?`}
          text="All officers of this bank lose access at once. You can restore the bank later."
          action="Hold to suspend"
          onConfirm={() => post(`/admin/banks/${suspending.id}/suspend`)}
          onClose={() => setSuspending(null)}
        />
      )}
    </>
  );
}
