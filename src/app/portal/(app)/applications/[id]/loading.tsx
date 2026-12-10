/** Shown instantly while a portal page loads, so tapping a tab always responds. */
export default function Loading() {
  const bar = "rounded-md bg-[#eaecf0]";
  return (
    <div aria-busy="true" aria-label="Loading">
      <div className={`${bar} mb-2 h-7 w-40`} />
      <div className={`${bar} mb-6 h-4 w-56`} />
      <div className="mb-4 grid gap-3 sm:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="pcard h-[104px] p-4"><div className={`${bar} h-4 w-32`} /><div className={`${bar} mt-8 h-3 w-full`} /></div>)}</div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="pcard h-64" /><div className="pcard h-64" />
      </div>
    </div>
  );
}
