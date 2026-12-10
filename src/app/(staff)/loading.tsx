/** Shown instantly while a staff page loads, so clicking in the sidebar always responds. */
export default function Loading() {
  const bar = "animate-pulse rounded-md bg-slate-100";
  return (
    <div aria-busy="true" aria-label="Loading">
      <div className={`${bar} mb-2 h-8 w-64`} />
      <div className={`${bar} mb-6 h-4 w-80`} />
      <div className="mb-6 grid gap-6 md:grid-cols-3">
        {[0, 1, 2].map((i) => <div key={i} className="card h-[104px] px-5 py-4"><div className={`${bar} h-4 w-32`} /><div className={`${bar} mt-4 h-6 w-12`} /></div>)}
      </div>
      <div className="card h-72" />
    </div>
  );
}
