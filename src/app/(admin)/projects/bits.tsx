import type { ProjectStatus } from "@/lib/project-data";

/** Collected so far against the project total, amber on lilac. */
export function ProgressBar({ value, total }: { value: number; total: number }) {
  const pct = total > 0 ? Math.min(100, Math.round((value / total) * 100)) : 0;
  return (
    <div className="h-2.5 w-full overflow-hidden rounded-full bg-lilac" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full bg-amber" style={{ width: `${pct}%` }} />
    </div>
  );
}

const STATUS_STYLE: Record<ProjectStatus, string> = {
  collecting: "bg-amber-soft text-amber-dark",
  in_progress: "bg-lilac text-indigo",
  done: "bg-green-badge text-green-ink",
};

export function StatusBadge({ status, label }: { status: ProjectStatus; label: string }) {
  return <span className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-[3px] text-12 font-bold ${STATUS_STYLE[status]}`}>{label}</span>;
}
