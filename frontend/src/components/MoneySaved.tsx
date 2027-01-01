import { formatTaka } from "@/lib/format";
import type { MoneyTotals } from "@/lib/overview";

/** The first question of everyone: how much of the stolen money is safe? */
export function MoneySaved({ totals }: { totals: MoneyTotals }) {
  const parts = [
    { text: "Frozen", amount: totals.frozen, colour: "bg-frozen-line" },
    { text: "Not frozen yet", amount: totals.notYet, colour: "bg-gold" },
    { text: "Not saved", amount: totals.notSaved, colour: "bg-field" },
    { text: "Taken as cash", amount: totals.cash, colour: "bg-lost-line" },
  ].filter((part) => part.amount > 0);

  return (
    <section className="flex flex-col gap-4 rounded-panel bg-dusk p-4 text-white sm:p-8">
      <div>
        <h2 className="text-frozen-soft">Money saved in this run</h2>
        <p className="text-[30px] leading-tight font-bold sm:text-[40px]">
          {formatTaka(totals.frozen)}{" "}
          <span className="inline-block text-lg font-normal sm:text-xl">of {formatTaka(totals.stolen)} stolen</span>
        </p>
      </div>
      {parts.length === 0 ? (
        <p className="text-white/80">No theft in this run yet. The stolen and the frozen money appear here.</p>
      ) : (
        <>
          <div className="fill-in flex h-6 gap-1 overflow-hidden rounded-full" aria-hidden>
            {parts.map(({ text, amount, colour }) => (
              <div key={text} className={`min-w-1 transition-[flex-grow] duration-700 ${colour}`} style={{ flex: `${amount} 1 0%` }} />
            ))}
          </div>
          <ul className="flex flex-wrap gap-x-8 gap-y-2">
            {parts.map(({ text, amount, colour }) => (
              <li key={text} className="flex items-center gap-2">
                <span className={`size-3 rounded-sm ${colour}`} aria-hidden />
                {text} <span className="font-semibold">{formatTaka(amount)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
