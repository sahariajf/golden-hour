type Props = { caption: string; head: string[]; children: React.ReactNode };

/**
 * A table where each row is its own card, so that the whole card can pour in while you scroll.
 * Below 768 px the cells stand under each other, and each Cell shows its own label.
 */
export function Table({ caption, head, children }: Props) {
  return (
    <table className="block w-full text-left md:-my-2 md:table md:border-separate md:border-spacing-x-0 md:border-spacing-y-2">
      <caption className="sr-only">{caption}</caption>
      <thead className="hidden text-sm text-muted md:table-header-group">
        <tr>{head.map((text) => <th key={text} scope="col" className="px-4 pt-2 font-medium">{text}</th>)}</tr>
      </thead>
      <tbody className="flex flex-col gap-3 md:table-row-group">{children}</tbody>
    </table>
  );
}

export const rowClass =
  "genie group block rounded-panel border border-line bg-surface px-4 py-3 md:table-row md:h-14 md:border-0 md:bg-transparent md:p-0";

type CellProps = { label?: string; middle?: boolean; className?: string; children: React.ReactNode };

export function Cell({ label, middle, className = "", children }: CellProps) {
  return (
    <td
      className={`flex flex-wrap justify-between gap-x-4 py-1 md:table-cell md:border-y md:border-line md:bg-surface md:px-4 md:py-3 md:first:rounded-l-panel md:first:border-l md:last:rounded-r-panel md:last:border-r md:group-hover:bg-page ${middle ? "md:align-middle" : "md:align-top"} ${className}`}
    >
      {label && <span className="text-muted md:hidden">{label}</span>}
      {children}
    </td>
  );
}
