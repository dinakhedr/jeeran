import { redirect } from "next/navigation";
import { LangSwitch } from "@/components/LangSwitch";
import { ScreenHeader } from "@/components/ScreenHeader";
import { currentBuilding } from "@/lib/building";
import { currentMonth } from "@/lib/data";
import { sql } from "@/lib/db";
import { getI18n } from "@/lib/i18n";
import { monthToDate } from "@/lib/ledger";
import { ProjectForm } from "./ProjectForm";

export default async function NewProjectPage() {
  const [{ locale, t }, building] = await Promise.all([getI18n(), currentBuilding()]);
  if (!building) redirect("/more");
  const rows = await sql`
    select f.id, f.number, fl.level, fl.name_ar, fl.name_en from jeeran.flats f join jeeran.floors fl on fl.id = f.floor_id
    where f.building_id = ${building.id} order by fl.level, f.number`;
  const flats = rows.map((r) => ({
    id: r.id as string,
    number: Number(r.number),
    level: Number(r.level),
    floor: (locale === "ar" ? r.name_ar : r.name_en) as string,
  }));

  return (
    <>
      <ScreenHeader title={t.addProject} subtitle={t.projectOwnersOnly} backHref="/projects" backLabel={t.back}>
        <LangSwitch locale={locale} t={t} />
      </ScreenHeader>
      <ProjectForm locale={locale} flats={flats} startMonth={monthToDate(currentMonth() + 1).slice(0, 7)} />
    </>
  );
}
