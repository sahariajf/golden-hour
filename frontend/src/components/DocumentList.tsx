"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { formatDay } from "@/lib/format";
import { useApi, useList } from "@/lib/hooks";
import type { BankDocument } from "@/lib/types";
import { PageTitle } from "./PageTitle";
import { Badge } from "./ui/Badge";
import { EmptyState } from "./ui/EmptyState";
import { Field } from "./ui/Field";
import { Loaded } from "./ui/Loaded";

/** "?open=NB-C14" in the address finds and opens that document. */
export function DocumentList() {
  const asked = useSearchParams().get("open") ?? "";
  const query = useList<BankDocument>("/documents", 30_000);
  const [search, setSearch] = useState(asked);
  const fits = (d: BankDocument) => `${d.id} ${d.issuer} ${d.title}`.toLowerCase().includes(search.trim().toLowerCase());

  return (
    <>
      <PageTitle title="Documents" />
      <Loaded
        query={query}
        isEmpty={({ items }) => items.length === 0}
        empty="No documents yet. The rules of the banks appear here when they are loaded."
      >
        {({ items }) => {
          const shown = items.filter(fits);
          return (
            <>
              <Field label="Find a document" type="search" value={search} onChange={({ target }) => setSearch(target.value)} />
              {shown.length === 0
                ? (asked && search === asked ? <NamedDocument id={asked} /> : <EmptyState>No document fits this search.</EmptyState>)
                : (
                  <ul className="flex flex-col gap-2">
                    {shown.map((d) => <li key={d.id} className="genie overflow-clip rounded-panel border border-line bg-surface"><DocumentRow item={d} startOpen={d.id === asked} /></li>)}
                  </ul>
                )}
            </>
          );
        }}
      </Loaded>
    </>
  );
}

/** A case can name a rule of another bank. It isn't in the list, but the officers of that case may read it. */
function NamedDocument({ id }: { id: string }) {
  const query = useApi<BankDocument>(`/documents/${encodeURIComponent(id)}`, 30_000);
  return (
    <Loaded query={query}>
      {(item) => <div className="overflow-clip rounded-panel border border-line bg-surface"><DocumentRow item={item} startOpen /></div>}
    </Loaded>
  );
}

function DocumentRow({ item, startOpen }: { item: BankDocument; startOpen: boolean }) {
  const [open, setOpen] = useState(startOpen);
  return (
    <details open={open} onToggle={({ currentTarget }) => setOpen(currentTarget.open)}>
      <summary className="min-h-14 cursor-pointer px-4 py-3 -outline-offset-2 hover:bg-page">
        <span className="inline-flex max-w-[calc(100%-24px)] flex-wrap items-center gap-x-4 gap-y-2 align-middle">
          <span className="font-semibold">{item.id}</span>
          <span>{item.title}</span>
          <span className="text-sm text-muted">{item.issuer}, in force from {formatDay(item.effective)}</span>
          {!item.inForce && <Badge tone="urgent">Replaced</Badge>}
        </span>
      </summary>
      {open && <div className="border-t border-line p-4 sm:p-6"><DocumentBody id={item.id} /></div>}
    </details>
  );
}

function DocumentBody({ id }: { id: string }) {
  const path = `/documents/${encodeURIComponent(id)}`;
  const query = useApi<BankDocument>(path, 30_000);
  return (
    <Loaded query={query}>
      {({ body, hasPdf }) => (
        <div className="flex flex-col gap-4">
          {body && <p className="max-w-prose wrap-break-word whitespace-pre-wrap">{body}</p>}
          {hasPdf && (
            <a href={`/api${path}/pdf`} target="_blank" rel="noopener" className="self-start font-medium text-primary underline">
              Open the PDF in a new tab
            </a>
          )}
          {!body && !hasPdf && <p className="text-muted">This document has no text.</p>}
        </div>
      )}
    </Loaded>
  );
}
