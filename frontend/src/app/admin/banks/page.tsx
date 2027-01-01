"use client";

import { useState } from "react";
import { ApprovalPanel } from "@/components/ApprovalPanel";
import { BankTable } from "@/components/BankTable";
import { PageTitle } from "@/components/PageTitle";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ErrorState } from "@/components/ui/ErrorState";
import { Loaded } from "@/components/ui/Loaded";
import { api, errorMessage } from "@/lib/api";
import { useList } from "@/lib/hooks";
import type { AdminBank, CaseSummary, Freeze } from "@/lib/types";

const approvePath = (officerId: number) => `/admin/officers/${officerId}/approve`;
const restorePath = (bank: AdminBank) => `/admin/banks/${bank.id}/restore`;

export default function BanksPage() {
  const query = useList<AdminBank>("/admin/banks");
  const cases = useList<CaseSummary>("/cases");
  const freezes = useList<Freeze>("/freezes");
  const [suspending, setSuspending] = useState<AdminBank | null>(null);
  const [busy, setBusy] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  async function post(path: string) {
    await api(path, { method: "POST" });
    await query.mutate();
  }

  async function run(path: string): Promise<boolean> {
    setBusy((old) => [...old, path]);
    setError(null);
    try {
      await post(path);
      return true;
    } catch (problem) {
      setError(errorMessage(problem));
      return false;
    } finally {
      setBusy((old) => old.filter((item) => item !== path));
    }
  }

  return (
    <>
      <PageTitle title="Banks" />
      {error && <ErrorState message={error} />}
      <Loaded query={query} isEmpty={({ items }) => items.length === 0} empty="No banks yet. The five banks appear here when the server is ready.">
        {({ items }) => {
          const paused = items.filter((bank) => bank.suspended).length;
          return (
            <>
              <ApprovalPanel banks={items} isBusy={(id) => busy.includes(approvePath(id))} onApprove={(id) => run(approvePath(id))} />
              <p className="text-muted">{items.length - paused} banks active, {paused} paused</p>
              <BankTable
                banks={items}
                cases={cases.data?.items}
                freezes={freezes.data?.items}
                isRestoring={(bank) => busy.includes(restorePath(bank))}
                onRestore={(bank) => run(restorePath(bank))}
                onSuspend={setSuspending}
              />
            </>
          );
        }}
      </Loaded>
      {suspending && (
        <ConfirmDialog
          title={`Suspend ${suspending.name}?`}
          text="All officers of this bank lose access at once. Our work on its cases goes on, and you can restore the bank later."
          action="Hold to suspend"
          onConfirm={() => post(`/admin/banks/${suspending.id}/suspend`)}
          onClose={() => setSuspending(null)}
        />
      )}
    </>
  );
}
