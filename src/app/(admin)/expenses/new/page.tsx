import { redirect } from "next/navigation";
import { LangSwitch } from "@/components/LangSwitch";
import { ScreenHeader } from "@/components/ScreenHeader";
import { currentBuilding } from "@/lib/building";
import { listCategories, listFeeTypes, todayCairo } from "@/lib/data";
import { getI18n } from "@/lib/i18n";
import { ExpenseForm } from "./ExpenseForm";

export default async function AddExpensePage({ searchParams }: PageProps<"/expenses/new">) {
  const [{ locale, t }, building] = await Promise.all([getI18n(), currentBuilding()]);
  if (!building) redirect("/more");
  const [categories, fees] = await Promise.all([listCategories(building.id), listFeeTypes(building.id)]);
  // Regular funds first, then projects (each project is its own fund).
  const all = [...fees.filter((f) => f.kind === "regular"), ...fees.filter((f) => f.kind !== "regular")];
  const { fund } = await searchParams;
  const pick = all.find((f) => f.id === fund);
  const funds = pick ? [pick, ...all.filter((f) => f !== pick)] : all;
  const today = todayCairo();
  const name = (x: { nameAr: string; nameEn: string }) => (locale === "ar" ? x.nameAr : x.nameEn);

  return (
    <>
      <ScreenHeader title={t.addExpense} subtitle={funds[0] ? name(funds[0]) : undefined} backHref={pick && pick.kind !== "regular" ? "/projects" : "/expenses"} backLabel={t.back}>
        <LangSwitch locale={locale} t={t} />
      </ScreenHeader>
      <ExpenseForm
        locale={locale}
        categories={categories.map((c) => ({ id: c.id, name: name(c) }))}
        funds={funds.map((f) => ({ id: f.id, name: name(f) }))}
        today={today}
        thisMonth={today.slice(0, 7)}
      />
    </>
  );
}
