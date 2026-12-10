// Loading placeholders. They mirror the real layouts so the screen keeps its shape when data arrives.

/** One grey placeholder bar. */
export const Sk = ({ className = "" }: { className?: string }) => <span aria-hidden className={`block animate-pulse rounded-md bg-slate-200/70 ${className}`} />;

/** Wraps a placeholder so screen readers hear "Loading" once instead of nothing. */
export const Busy = ({ label = "Loading", className = "", children }: { label?: string; className?: string; children: React.ReactNode }) => (
  <div role="status" aria-busy="true" aria-label={label} className={className}>{children}</div>
);

/** Rows of a list inside a card: avatar dot, two lines, a chip on the right. */
export function SkRows({ n = 4, avatar = true }: { n?: number; avatar?: boolean }) {
  return (
    <ul className="divide-y divide-slate-100">
      {Array.from({ length: n }, (_, i) => (
        <li key={i} className="flex items-center gap-3 py-3">
          {avatar && <Sk className="size-8 shrink-0 rounded-full" />}
          <div className="min-w-0 flex-1 space-y-2"><Sk className="h-3.5 w-2/3" /><Sk className="h-3 w-1/3" /></div>
          <Sk className="h-5 w-16 rounded-full" />
        </li>
      ))}
    </ul>
  );
}

/** A card with a heading and list rows. */
export function SkCard({ rows = 4, className = "", avatar = true }: { rows?: number; className?: string; avatar?: boolean }) {
  return (
    <Busy className={`card p-5 ${className}`}>
      <Sk className="mb-3 h-5 w-40" />
      <SkRows n={rows} avatar={avatar} />
    </Busy>
  );
}

/** Generic list page: title, a toolbar of tabs and a table. Used while any staff page loads. */
export function ListPageSkeleton() {
  return (
    <Busy>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2"><Sk className="h-8 w-56" /><Sk className="h-5 w-80 max-w-full" /></div>
        <Sk className="h-10 w-36 rounded-lg" />
      </div>
      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="flex gap-2">{[0, 1, 2, 3].map((i) => <Sk key={i} className="h-8 w-24 rounded-lg" />)}</div>
          <Sk className="h-10 w-64 rounded-lg" />
        </div>
        <div className="h-11 border-y border-slate-200 bg-[#f2f4f7]" />
        <div className="px-5"><SkRows n={8} /></div>
      </div>
    </Busy>
  );
}
