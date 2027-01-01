export function PageTitle({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <h1 className="text-[28px] font-bold">{title}</h1>
      {children}
    </div>
  );
}
