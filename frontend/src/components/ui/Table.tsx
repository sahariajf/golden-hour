type Props = { caption: string; head: string[]; children: React.ReactNode };

/** A table on wide screens. Below 768 px each row becomes a card, and each Cell shows its own label. */
export function Table({ caption, head, children }: Props) {
  return (
    <div className="overflow-hidden rounded-panel border border-line bg-surface">
      <table className="block w-full text-left md:table">
        <caption className="sr-only">{caption}</caption>
        <thead className="hidden border-b border-line text-sm text-muted md:table-header-group">
          <tr>{head.map((text) => <th key={text} scope="col" className="px-4 py-3 font-medium">{text}</th>)}</tr>
        </thead>
        <tbody className="block divide-y divide-line md:table-row-group">{children}</tbody>
      </table>
    </div>
  );
}

export const rowClass = "block px-4 py-3 hover:bg-page md:table-row md:h-14 md:p-0";

export function Cell({ label, children, className = "" }: { label?: string; children: React.ReactNode; className?: string }) {
  return (
    <td className={`flex flex-wrap justify-between gap-x-4 py-1 md:table-cell md:px-4 md:py-3 md:align-top ${className}`}>
      {label && <span className="text-muted md:hidden">{label}</span>}
      {children}
    </td>
  );
}
