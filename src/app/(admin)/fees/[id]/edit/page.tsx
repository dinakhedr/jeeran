import { notFound, redirect } from "next/navigation";
import { LangSwitch } from "@/components/LangSwitch";
import { ScreenHeader } from "@/components/ScreenHeader";
import { currentBuilding } from "@/lib/building";
import { currentMonth, getFees } from "@/lib/data";
import { getI18n } from "@/lib/i18n";
import { FeeEditForm } from "./FeeEditForm";

/** Name, banner colour and payment rules of one fee type. */
export default async function EditFeePage({ params }: PageProps<"/fees/[id]/edit">) {
  const [{ locale, t }, building] = await Promise.all([getI18n(), currentBuilding()]);
  if (!building) redirect("/more");
  const { id } = await params;
  const fee = (await getFees(building, currentMonth())).find((f) => f.id === id && f.kind === "regular");
  if (!fee) notFound();
  const always = fee.overrides.filter((o) => o.rule === "always").map((o) => o.number);
  const whoPays = [
    t.nOfFlats(fee.payingFlats, fee.totalFlats),
    !fee.payingStatuses.includes("empty") ? t.emptyExcluded : null,
    always.length ? t.exceptFlats(always.join(", ")) : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      <ScreenHeader title={t.editFeeType} subtitle={locale === "ar" ? fee.nameAr : fee.nameEn} backHref="/fees" backLabel={t.back}>
        <LangSwitch locale={locale} t={t} />
      </ScreenHeader>
      <FeeEditForm
        locale={locale}
        whoPays={whoPays}
        fee={{
          id: fee.id,
          nameAr: fee.nameAr,
          nameEn: fee.nameEn,
          color: fee.color,
          payOptions: fee.payOptions,
          dueDay: fee.dueDay,
          graceDays: fee.graceDays,
          allowPrepayNextYear: fee.allowPrepayNextYear,
        }}
      />
    </>
  );
}
