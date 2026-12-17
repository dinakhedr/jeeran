// Shown at once while a screen's data loads, so a tap on a tab answers right away.
export function PageSkeleton() {
  const block = "animate-pulse rounded-2xl bg-white/70";
  return (
    <div aria-busy="true" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2.5">
        <div className={`${block} h-10 w-40`} />
        <div className={`${block} h-10 w-20`} />
      </div>
      <div className="h-[88px] animate-pulse rounded-[22px] bg-indigo/15" />
      <div className={`${block} h-12`} />
      <div className="flex gap-2">
        <div className={`${block} h-[70px] flex-1`} />
        <div className={`${block} h-[70px] flex-1`} />
        <div className={`${block} h-[70px] flex-1`} />
      </div>
      <div className={`${block} h-40`} />
      <div className={`${block} h-28`} />
    </div>
  );
}
