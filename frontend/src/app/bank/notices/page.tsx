"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { NoticeForm } from "@/components/NoticeForm";
import { PageTitle } from "@/components/PageTitle";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Loaded } from "@/components/ui/Loaded";
import { Panel } from "@/components/ui/Panel";
import { api } from "@/lib/api";
import { formatTime } from "@/lib/format";
import { useList } from "@/lib/hooks";
import type { Notice } from "@/lib/types";

type Open = { kind: "form"; notice: Notice | null } | { kind: "remove"; notice: Notice } | null;

export default function NoticesPage() {
  const query = useList<Notice>("/notices");
  const [open, setOpen] = useState<Open>(null);
  const close = () => setOpen(null);

  async function remove(notice: Notice) {
    await api(`/notices/${notice.id}`, { method: "DELETE" });
    await query.mutate();
  }

  return (
    <>
      <PageTitle title="Notices">
        <Button onClick={() => setOpen({ kind: "form", notice: null })}><Plus size={20} aria-hidden />Add notice</Button>
      </PageTitle>
      <p className="text-muted">The AI reads these notices when it answers your customers.</p>
      <Loaded
        query={query}
        shape="cards"
        isEmpty={({ items }) => items.length === 0}
        empty="No notices yet. Add one, and the AI uses it in its next answer."
      >
        {({ items }) => items.map((notice) => (
          <Panel key={notice.id} className="genie" title={notice.title}>
            <p className="wrap-break-word whitespace-pre-wrap">{notice.text}</p>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
              <p className="text-sm text-muted">Changed {formatTime(notice.updatedAt)}</p>
              <div className="flex gap-2">
                <Button variant="secondary" aria-label={`Edit ${notice.title}`} onClick={() => setOpen({ kind: "form", notice })}>
                  <Pencil size={20} aria-hidden />Edit
                </Button>
                <Button variant="secondary" aria-label={`Remove ${notice.title}`} onClick={() => setOpen({ kind: "remove", notice })}>
                  <Trash2 size={20} aria-hidden />Remove
                </Button>
              </div>
            </div>
          </Panel>
        ))}
      </Loaded>
      {open?.kind === "form" && <NoticeForm notice={open.notice} onSaved={() => query.mutate()} onClose={close} />}
      {open?.kind === "remove" && (
        <ConfirmDialog
          title="Remove this notice?"
          text={`"${open.notice.title}" will be deleted, and the AI stops using it.`}
          action="Hold to remove"
          onConfirm={() => remove(open.notice)}
          onClose={close}
        />
      )}
    </>
  );
}
