import { Busy, Sk, SkCard, SkRows } from "@/components/skeleton";

/** "Needs your attention" cards. */
export function TilesSkeleton({ n = 4 }: { n?: number }) {
  return (
    <Busy label="Loading tasks" className={`grid gap-4 md:grid-cols-2 ${n === 4 ? "xl:grid-cols-4" : "xl:grid-cols-3"}`}>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="card flex h-[232px] flex-col border-t-4 border-t-slate-200 p-4">
          <div className="flex items-center gap-3"><Sk className="size-9 rounded-full" /><Sk className="h-4 w-32" /></div>
          <Sk className="mt-4 h-8 w-12" />
          <Sk className="mt-2 h-3 w-28" />
          <div className="mt-4 space-y-2"><Sk className="h-3 w-full" /><Sk className="h-3 w-4/5" /></div>
          <Sk className="mt-auto h-8 w-full rounded-lg" />
        </div>
      ))}
    </Busy>
  );
}

/** Today's consultations. */
export function ScheduleSkeleton() {
  return (
    <Busy label="Loading today's consultations" className="card p-5">
      <Sk className="mb-4 h-5 w-48" />
      <ul className="divide-y divide-slate-100">
        {[0, 1, 2, 3].map((i) => (
          <li key={i} className="flex items-center gap-4 py-3">
            <Sk className="h-10 w-14 rounded-lg" />
            <div className="flex-1 space-y-2"><Sk className="h-3.5 w-1/2" /><Sk className="h-3 w-1/3" /></div>
            <Sk className="h-5 w-20 rounded-full" />
          </li>
        ))}
      </ul>
    </Busy>
  );
}

/** Overview metric cards. */
export function MetricsSkeleton() {
  return (
    <Busy label="Loading overview" className="grid gap-4 sm:grid-cols-3">
      {[0, 1, 2].map((i) => <div key={i} className="card space-y-3 p-5"><Sk className="h-3.5 w-28" /><Sk className="h-8 w-16" /><Sk className="h-3 w-32" /></div>)}
    </Busy>
  );
}

export const SideSkeleton = ({ rows = 4 }: { rows?: number }) => <SkCard rows={rows} />;

/** Whole dashboard, shown while the page itself starts (navigation). */
export function DashboardSkeleton() {
  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2"><Sk className="h-8 w-72" /><Sk className="h-5 w-96 max-w-full" /></div>
        <div className="flex gap-3"><Sk className="h-10 w-36 rounded-lg" /><Sk className="h-10 w-36 rounded-lg" /></div>
      </div>
      <Sk className="mb-3 h-4 w-40" />
      <TilesSkeleton />
      <div className="mt-8 grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_380px] 2xl:grid-cols-[minmax(0,1fr)_460px]">
        <ScheduleSkeleton />
        <Busy className="card p-5"><Sk className="mb-3 h-5 w-32" /><SkRows n={4} /></Busy>
      </div>
    </div>
  );
}
