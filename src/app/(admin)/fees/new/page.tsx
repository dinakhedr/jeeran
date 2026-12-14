import { LangSwitch } from "@/components/LangSwitch";
import { ScreenHeader } from "@/components/ScreenHeader";
import { todayCairo } from "@/lib/data";
import { getI18n } from "@/lib/i18n";
import { FeeTypeForm } from "./FeeTypeForm";

export default async function NewFeeTypePage() {
  const { locale, t } = await getI18n();
  return (
    <>
      <ScreenHeader title={t.addFeeType} subtitle={t.feesAndFunds} backHref="/fees" backLabel={t.back}>
        <LangSwitch locale={locale} t={t} />
      </ScreenHeader>
      <FeeTypeForm locale={locale} thisMonth={todayCairo().slice(0, 7)} />
    </>
  );
}
