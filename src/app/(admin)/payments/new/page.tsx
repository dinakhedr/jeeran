import { redirect } from "next/navigation";
import { LangSwitch } from "@/components/LangSwitch";
import { ScreenHeader } from "@/components/ScreenHeader";
import { currentBuilding } from "@/lib/building";
import { currentMonth, getRecordContext, listFeeTypes, listFlatNumbers, todayCairo } from "@/lib/data";
import { getI18n } from "@/lib/i18n";
import { RecordForm } from "./RecordForm";

export default async function RecordPaymentPage({ searchParams }: PageProps<"/payments/new">) {
  const [{ locale, t }, building] = await Promise.all([getI18n(), currentBuilding()]);
  if (!building) redirect("/more");
  const sp = await searchParams;
  const [flats, fees] = await Promise.all([listFlatNumbers(building.id), listFeeTypes(building.id)]);
  const regular = fees.filter((f) => f.kind === "regular");
  if (!flats.length || !regular.length) redirect("/payments");
  const number = flats.some((f) => String(f.number) === sp.flat) ? Number(sp.flat) : flats[0].number;
  const feeId = regular.some((f) => f.id === sp.fee) ? String(sp.fee) : regular[0].id;
  const now = currentMonth();
  const ctx = await getRecordContext(building, number, feeId, now);
  if (!ctx) redirect("/payments");
  const name = locale === "ar" ? building.nameAr : building.nameEn;

  return (
    <>
      <ScreenHeader title={t.recordPayment} subtitle={name} backHref={sp.flat ? `/flats/${number}` : "/payments"} backLabel={t.back}>
        <LangSwitch locale={locale} t={t} />
      </ScreenHeader>
      <RecordForm
        key={`${number}-${feeId}`}
        locale={locale}
        flats={flats.map((f) => ({ number: f.number, floor: locale === "ar" ? f.floorAr : f.floorEn }))}
        flat={number}
        fees={regular.map((f) => ({ id: f.id, name: locale === "ar" ? f.nameAr : f.nameEn }))}
        feeId={feeId}
        months={ctx.months}
        now={now}
        today={todayCairo()}
        people={ctx.people}
      />
    </>
  );
}
