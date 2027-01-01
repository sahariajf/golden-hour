"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { formatTime } from "@/lib/format";
import { useList } from "@/lib/hooks";
import { RUN_STATUS } from "@/lib/labels";
import type { Run } from "@/lib/types";

/** Keeps the chosen run in the address, so a link shows the same run to everyone. */
export function RunMenu() {
  const { data } = useList<Run>("/runs", 10_000);
  const router = useRouter();
  const pathname = usePathname();
  const chosen = useSearchParams().get("run") ?? "";
  if (!data?.items.length) return null;

  return (
    <label className="flex flex-wrap items-center gap-2 font-medium">
      Run
      <select
        value={chosen}
        onChange={({ target }) => router.replace(target.value ? `${pathname}?run=${target.value}` : pathname)}
        className="h-12 max-w-full rounded-control border border-field bg-surface px-3"
      >
        <option value="">Newest run</option>
        {data.items.map((run) => (
          <option key={run.id} value={run.id}>
            {run.label}, {RUN_STATUS[run.status].toLowerCase()}, {formatTime(run.startedAt)}
          </option>
        ))}
      </select>
    </label>
  );
}
