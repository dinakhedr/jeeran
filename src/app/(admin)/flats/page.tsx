import Link from "next/link";
import { redirect } from "next/navigation";
import { HouseIcon, KeyIcon } from "@/components/Icons";
import { LangSwitch } from "@/components/LangSwitch";
import { ScreenHeader } from "@/components/ScreenHeader";
import { currentBuilding } from "@/lib/building";
import { currentMonth, getFlatSummaries, type FlatSummary } from "@/lib/data";
import { amount } from "@/lib/format";
import { getI18n } from "@/lib/i18n";

type Filter = "all" | "late" | "rented" | "empty";
type Tone = "late" | "empty" | "credit" | "paid";

function tone(f: FlatSummary): Tone {
  if (f.unpaid > 0.004) return "late";
  if (f.status === "empty" && !f.charged) return "empty";
  if (f.credit > 0.004) return "credit";
  return "paid";
}

const TONE_STYLE: Record<Tone, string> = {
  late: "bg-late border border-late text-white",
  credit: "bg-credit border border-credit text-white",
  paid: "bg-indigo border border-indigo text-white",
  empty: "bg-lilac border-[1.5px] border-dashed border-past-line text-muted",
};

export default async function FlatsPage({ searchParams }: PageProps<"/flats">) {
  const [{ locale, t }, building] = await Promise.all([getI18n(), currentBuilding()]);
  if (!building) redirect("/more");
  const { f } = await searchParams;
  const filter: Filter = f === "late" || f === "rented" || f === "empty" ? f : "all";
  const flats = await getFlatSummaries(building, currentMonth());
  const counts = {
    all: flats.length,
    late: flats.filter((x) => tone(x) === "late").length,
    rented: flats.filter((x) => x.status === "rented").length,
    empty: flats.filter((x) => x.status === "empty").length,
  };
  const shown = flats.filter((x) =>
    filter === "all" ? true : filter === "late" ? tone(x) === "late" : x.status === filter,
  );
  // Ground first, going up.
  const floors = [...new Map(shown.map((x) => [x.floorLevel, x])).values()].sort((a, b) => a.floorLevel - b.floorLevel);
  const name = locale === "ar" ? building.nameAr : building.nameEn;

  const chip = (key: Filter, label: string) => (
    <Link
      key={key}
      href={key === "all" ? "/flats" : `/flats?f=${key}`}
      className={`flex h-9 items-center rounded-full px-3.5 text-14 font-semibold no-underline ${
        filter === key ? "bg-indigo text-white" : "border-[1.5px] border-lilac-2 bg-white text-ink"
      }`}
    >
      {label} {counts[key]}
    </Link>
  );

  return (
    <>
      <ScreenHeader title={t.flats} subtitle={t.buildingFlatsCount(name, flats.length)}>
        <Link
          href="/codes"
          className="flex h-10 shrink-0 items-center rounded-xl bg-white px-3 text-14 font-bold whitespace-nowrap text-indigo no-underline"
        >
          {t.accessCodes}
        </Link>
        <LangSwitch locale={locale} t={t} />
      </ScreenHeader>
      <div className="flex gap-2 overflow-x-auto">
        {chip("all", t.all)}
        {chip("late", t.late)}
        {chip("rented", t.rented)}
        {chip("empty", t.empty)}
      </div>
      <section className="flex flex-col gap-3.5 rounded-[18px] bg-white p-4">
        {floors.map((fl) => (
          <div key={fl.floorLevel} className="flex flex-col gap-1.5">
            <span className="text-13 font-bold text-muted">{locale === "ar" ? fl.floorAr : fl.floorEn}</span>
            <div className="grid grid-cols-4 gap-2">
              {shown
                .filter((x) => x.floorLevel === fl.floorLevel)
                .map((x) => {
                  const tn = tone(x);
                  return (
                    <Link
                      key={x.id}
                      href={`/flats/${x.number}`}
                      className={`relative flex min-w-0 flex-col items-center gap-0.5 rounded-xl px-1 pt-[9px] pb-2 no-underline ${TONE_STYLE[tn]}`}
                    >
                      {x.status !== "empty" && x.status && (
                        <span className="absolute end-[5px] top-[5px] flex">
                          {x.status === "rented" ? <KeyIcon /> : <HouseIcon />}
                        </span>
                      )}
                      <span className="text-18 font-bold">{x.number}</span>
                      <span className={`truncate text-12 font-semibold ${tn === "paid" ? "text-lilac-2" : ""}`}>
                        {tn === "late" && (
                          <span className="whitespace-nowrap">
                            {amount(x.unpaid)} <span className="text-11">{t.currency}</span>
                          </span>
                        )}
                        {tn === "credit" && (
                          <span className="whitespace-nowrap">
                            +{amount(x.credit)} <span className="text-11">{t.currency}</span>
                          </span>
                        )}
                        {tn === "paid" && `✓ ${t.paid}`}
                        {tn === "empty" && t.empty}
                      </span>
                    </Link>
                  );
                })}
            </div>
          </div>
        ))}
        <div className="flex flex-wrap justify-between gap-2 border-t border-line pt-2.5">
          {(
            [
              ["paid", t.paid],
              ["late", t.late],
              ["credit", t.credit],
              ["empty", t.empty],
            ] as [Tone, string][]
          ).map(([k, label]) => (
            <span key={k} className="flex items-center gap-1.5 text-12">
              <span className={`box-border h-4 w-4 rounded-[5px] ${TONE_STYLE[k]}`} />
              {label}
            </span>
          ))}
        </div>
        <div className="flex gap-4">
          <span className="flex items-center gap-1 text-12 text-muted">
            <HouseIcon color="#55577A" /> {t.ownerOccupied}
          </span>
          <span className="flex items-center gap-1 text-12 text-muted">
            <KeyIcon color="#55577A" /> {t.rented}
          </span>
        </div>
      </section>
    </>
  );
}
