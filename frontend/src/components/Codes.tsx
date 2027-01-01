import Link from "next/link";

/** Ids of rules or evidence. With hrefOf they are links. */
export function Codes({ label, ids, hrefOf }: { label: string; ids: string[]; hrefOf?: (id: string) => string }) {
  if (ids.length === 0) return null;
  return (
    <p className="text-sm">
      <span className="text-muted">{label}: </span>
      {ids.map((id, i) => (
        <span key={id}>
          {i > 0 && ", "}
          {hrefOf ? <Link href={hrefOf(id)} className="font-medium text-primary underline">{id}</Link> : <span className="font-medium">{id}</span>}
        </span>
      ))}
    </p>
  );
}
