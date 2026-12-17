import { notFound, redirect } from "next/navigation";
import { ErrorNote } from "@/components/Form";
import { LangSwitch } from "@/components/LangSwitch";
import { SavedNotice } from "@/components/Notice";
import { ScreenHeader } from "@/components/ScreenHeader";
import { currentBuilding } from "@/lib/building";
import { getFlatEdit, todayCairo } from "@/lib/data";
import { getI18n } from "@/lib/i18n";
import { FlatEditForm } from "./FlatEditForm";

export default async function EditFlatPage({ params, searchParams }: PageProps<"/flats/[number]/edit">) {
  const [{ locale, t }, building] = await Promise.all([getI18n(), currentBuilding()]);
  if (!building) redirect("/more");
  const { number } = await params;
  const { saved, error } = await searchParams;
  const flat = /^\d+$/.test(number) ? await getFlatEdit(building, Number(number)) : null;
  if (!flat) notFound();
  const today = todayCairo();
  const n = String(flat.number);
  const errorText = typeof error === "string" ? (t.flatErrors[error] ?? t.errors.invalid) : undefined;

  return (
    <>
      <ScreenHeader
        title={t.editFlat}
        subtitle={`${t.flatN(flat.number)} · ${locale === "ar" ? flat.floorAr : flat.floorEn}`}
        backHref={`/flats/${n}`}
        backLabel={t.back}
      >
        <LangSwitch locale={locale} t={t} />
      </ScreenHeader>

      <div id="form" className="contents" />
      {saved && <SavedNotice text={t.flatSaved} />}
      <ErrorNote text={errorText} />
      <FlatEditForm
        locale={locale}
        today={today}
        flat={{
          number: flat.number,
          statuses: flat.statuses,
          owner: flat.owner,
          pastOwners: flat.pastOwners,
          tenants: flat.tenants,
          pastTenants: flat.pastTenants,
        }}
      />
    </>
  );
}
