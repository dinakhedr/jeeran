import Link from "next/link";

export function YearTabs({ years, current, base }: { years: number[]; current: number; base: string }) {
  return (
    <div className="flex gap-2 overflow-x-auto">
      {years.map((y) => (
        <Link
          key={y}
          href={`${base}?y=${y}`}
          className={`flex h-9 items-center rounded-full px-3.5 text-14 font-semibold no-underline ${
            y === current ? "bg-indigo text-white" : "border-[1.5px] border-lilac-2 bg-white text-ink"
          }`}
        >
          {y}
        </Link>
      ))}
    </div>
  );
}
