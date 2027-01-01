import { formatTaka } from "@/lib/format";
import { frozenByBank } from "@/lib/overview";
import type { AdminBank, CaseSummary, Freeze } from "@/lib/types";
import { Badge } from "./ui/Badge";
import { Button } from "./ui/Button";
import { Cell, rowClass, Table } from "./ui/Table";

type Props = {
  banks: AdminBank[];
  /** Undefined while they load. Access must stay manageable without them. */
  cases?: CaseSummary[];
  freezes?: Freeze[];
  isRestoring: (bank: AdminBank) => boolean;
  onRestore: (bank: AdminBank) => void;
  onSuspend: (bank: AdminBank) => void;
};

/** One row for each bank. Officers who still wait are in the panel above, not here. */
export function BankTable({ banks, cases, freezes, isRestoring, onRestore, onSuspend }: Props) {
  const frozen = freezes && new Map(frozenByBank(freezes).map(({ bank, amount }) => [bank, amount]));
  const openAt = (bank: AdminBank) => cases?.filter((c) => c.state !== "CLOSED" && c.banks.includes(bank.id)).length;

  return (
    <Table caption="Banks" head={["Bank", "Status", "Officers", "Open cases", "Frozen", "Action"]}>
      {banks.map((bank) => (
        <tr key={bank.id} className={rowClass}>
          <Cell middle>
            <div className="flex items-center gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-control bg-dusk font-semibold text-gold" aria-hidden>
                {bank.name[0]}
              </span>
              <span className="text-lg font-semibold">{bank.name}</span>
            </div>
          </Cell>
          <Cell label="Status" middle>
            {bank.suspended ? <Badge tone="lost">Access paused</Badge> : <Badge tone="good">Active</Badge>}
          </Cell>
          <Cell label="Officers" middle><Officers bank={bank} /></Cell>
          <Cell label="Open cases" middle>{openAt(bank) ?? <NotLoaded />}</Cell>
          <Cell label="Frozen" middle>
            {frozen ? <span className="font-medium text-frozen">{formatTaka(frozen.get(bank.id) ?? 0)}</span> : <NotLoaded />}
          </Cell>
          <Cell middle>
            {bank.suspended ? (
              <Button variant="secondary" className="w-full" aria-label={`Restore ${bank.name}`} progress={isRestoring(bank) ? "busy" : null} onClick={() => onRestore(bank)}>
                Restore
              </Button>
            ) : (
              <Button variant="secondary" className="w-full" aria-label={`Suspend ${bank.name}`} onClick={() => onSuspend(bank)}>Suspend</Button>
            )}
          </Cell>
        </tr>
      ))}
    </Table>
  );
}

function Officers({ bank }: { bank: AdminBank }) {
  const approved = bank.officers.filter((o) => o.access !== "PENDING");
  if (approved.length === 0) return <span className="text-muted">None approved yet</span>;
  return (
    <ul className="flex min-w-0 flex-col gap-2 text-right md:text-left">
      {approved.map((officer) => (
        <li key={officer.id}>
          <p className="font-medium wrap-break-word">{officer.name}</p>
          <p className="text-sm wrap-anywhere text-muted">{officer.email}</p>
        </li>
      ))}
    </ul>
  );
}

const NotLoaded = () => <span className="text-muted" aria-label="Not loaded yet">…</span>;
