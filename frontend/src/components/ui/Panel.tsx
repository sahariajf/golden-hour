export function Panel({ title, className = "", children }: { title?: string; className?: string; children: React.ReactNode }) {
  return (
    <section className={`rounded-panel border border-line bg-surface p-4 sm:p-6 ${className}`}>
      {title && <h2 className="mb-4 text-xl font-semibold">{title}</h2>}
      {children}
    </section>
  );
}
