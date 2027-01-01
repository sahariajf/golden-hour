export type Shape = "rows" | "cards" | "case" | "overview";

/** Grey blocks in the shape of the page that comes, so that nothing jumps when the data is here. */
export function Skeleton({ shape = "rows" }: { shape?: Shape }) {
  return <div role="status" aria-label="Loading" className="flex flex-col gap-6">{shapes[shape]}</div>;
}

const Bar = ({ className }: { className: string }) => <div className={`shimmer rounded-control ${className}`} />;
const box = "rounded-panel border border-line bg-surface p-4 sm:p-6";

const times = (count: number, item: (i: number) => React.ReactNode) => Array.from({ length: count }, (_, i) => item(i));

const row = (i: number) => (
  <div key={i} className="flex items-start justify-between gap-6 rounded-panel border border-line bg-surface p-4">
    <div className="flex flex-1 flex-col gap-3">
      <Bar className="h-5 w-3/4 max-w-96" />
      <div className="flex gap-2"><Bar className="h-7 w-32" /><Bar className="h-7 w-20" /></div>
    </div>
    <Bar className="hidden h-5 w-24 md:block" />
    <Bar className="h-5 w-16" />
  </div>
);

const rows = <div className="flex flex-col gap-2">{times(4, row)}</div>;

const shapes: Record<Shape, React.ReactNode> = {
  rows,
  cards: times(3, (i) => (
    <div key={i} className={`flex flex-col gap-4 ${box}`}>
      <div className="flex justify-between gap-6"><Bar className="h-6 w-40" /><Bar className="h-12 w-32" /></div>
      <Bar className="h-5 w-full" />
      <Bar className="h-5 w-2/3" />
    </div>
  )),
  case: (
    <>
      <div className="flex flex-col gap-4">
        <Bar className="h-8 w-2/3" />
        <div className="flex gap-2"><Bar className="h-7 w-40" /><Bar className="h-7 w-24" /></div>
        <div className="flex gap-12">{times(3, (i) => <Bar key={i} className="h-12 w-20" />)}</div>
      </div>
      <div className={`flex items-center gap-4 overflow-hidden ${box}`}>
        {times(4, (i) => <Bar key={i} className="h-36 w-44 shrink-0" />)}
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-[3fr_2fr]">{rows}<Bar className="h-48 rounded-panel" /></div>
    </>
  ),
  overview: (
    <>
      <div className="h-52 rounded-panel bg-dusk" />
      <div className={`flex flex-col gap-4 ${box}`}>
        {times(3, (i) => (
          <div key={i} className="flex items-center gap-4">
            <Bar className="size-11 shrink-0" /><Bar className="h-10 flex-1" /><Bar className="h-12 w-28" />
          </div>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        {times(2, (i) => <div key={i} className={`flex flex-col gap-4 ${box}`}>{times(5, (j) => <Bar key={j} className="h-8" />)}</div>)}
      </div>
    </>
  ),
};
