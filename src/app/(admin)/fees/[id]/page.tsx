import { notFound, redirect } from "next/navigation";
import { LangSwitch } from "@/components/LangSwitch";
import { ScreenHeader } from "@/components/ScreenHeader";
import { saveWhoPays } from "@/lib/actions/money";
import { currentBuilding } from "@/lib/building";
import { currentMonth, getFees, getFlatsWithStatus } from "@/lib/data";
import { getI18n } from "@/lib/i18n";

/** Who pays a fee: which flat statuses pay, plus per-flat exceptions. */
export default async function WhoPaysPage({ params }: PageProps<"/fees/[id]">) {
  const [{ locale, t }, building] = await Promise.all([getI18n(), currentBuilding()]);
  if (!building) redirect("/more");
  const { id } = await params;
  const now = currentMonth();
  const [fees, flats] = await Promise.all([getFees(building, now), getFlatsWithStatus(building, now)]);
  const fee = fees.find((f) => f.id === id);
  if (!fee) notFound();
  const rule = (flatId: string) => fee.overrides.find((o) => o.flatId === flatId)?.rule ?? "default";

  return (
    <>
      <ScreenHeader title={t.whoPays} subtitle={locale === "ar" ? fee.nameAr : fee.nameEn} backHref="/fees" backLabel={t.back}>
        <LangSwitch locale={locale} t={t} />
      </ScreenHeader>
      <form action={saveWhoPays} className="flex flex-col gap-3">
        <input type="hidden" name="fee" value={fee.id} />
        <section className="flex flex-col rounded-[18px] bg-white px-4 pt-3.5 pb-1">
          <h2 className="m-0 pb-1.5 text-16 font-bold text-indigo">{t.flatsThatPay}</h2>
          {(["owner", "rented", "empty"] as const).map((s) => (
            <label key={s} className="flex cursor-pointer items-center gap-3 border-t border-line py-3">
              <input type="checkbox" name={`status_${s}`} defaultChecked={fee.payingStatuses.includes(s)} className="h-5 w-5 accent-indigo" />
              <span className="grow text-15 font-semibold">{t.statusName[s]}</span>
              <span className="text-13 text-muted">{flats.filter((f) => f.status === s).length}</span>
            </label>
          ))}
        </section>

        <section className="flex flex-col rounded-[18px] bg-white px-4 pt-3.5 pb-1">
          <h2 className="m-0 text-16 font-bold text-indigo">{t.exceptions}</h2>
          <span className="pb-2 text-12 text-muted">{t.exceptionsHint}</span>
          {flats.map((f) => (
            <div key={f.id} className="flex items-center gap-2.5 border-t border-line py-2">
              <span className="flex min-w-0 grow flex-col">
                <span className="truncate text-15 font-semibold">{t.flatN(f.number)}</span>
                <span className="truncate text-12 text-muted">{f.status ? t.statusName[f.status] : "—"}</span>
              </span>
              <select
                name={`flat_${f.id}`}
                defaultValue={rule(f.id)}
                className="h-10 w-[45%] shrink-0 rounded-[10px] border-[1.5px] border-lilac-2 bg-white px-2 text-14 font-semibold"
              >
                <option value="default">{t.ruleDefault}</option>
                <option value="always">{t.ruleAlways}</option>
                <option value="exempt">{t.ruleExempt}</option>
              </select>
            </div>
          ))}
        </section>
        <button type="submit" className="flex h-[52px] items-center justify-center rounded-2xl bg-indigo text-16 font-bold text-white">
          {t.save}
        </button>
      </form>
    </>
  );
}
