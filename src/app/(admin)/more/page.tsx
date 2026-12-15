import Link from "next/link";
import { chooseBuilding, signOut } from "@/app/actions";
import { ChevronForward } from "@/components/Icons";
import { LangSwitch } from "@/components/LangSwitch";
import { ScreenHeader } from "@/components/ScreenHeader";
import { requireAdmin } from "@/lib/auth";
import { currentBuilding } from "@/lib/building";
import { listBuildings } from "@/lib/data";
import { getI18n } from "@/lib/i18n";

export default async function MorePage() {
  const [{ locale, t }, admin, buildings, current] = await Promise.all([getI18n(), requireAdmin(), listBuildings(), currentBuilding()]);
  const card = "flex flex-col rounded-[18px] bg-white px-4 pt-3.5 pb-1";
  return (
    <>
      <ScreenHeader title={t.more} subtitle={current ? (locale === "ar" ? current.nameAr : current.nameEn) : undefined}>
        <LangSwitch locale={locale} t={t} />
      </ScreenHeader>

      <section className={card}>
        <h2 className="m-0 pb-1.5 text-16 font-bold text-indigo">{t.buildings}</h2>
        {buildings.map((b) => (
          <form key={b.id} action={chooseBuilding} className="border-t border-line">
            <input type="hidden" name="building" value={b.id} />
            <button type="submit" className="flex w-full items-center gap-2.5 py-3 text-start">
              <span className="flex min-w-0 grow flex-col">
                <span className={`truncate text-15 ${current?.id === b.id ? "font-bold text-indigo" : "font-semibold text-ink"}`}>
                  {locale === "ar" ? b.nameAr : b.nameEn}
                </span>
                <span className="text-12 text-muted">{t.buildingFlatsCount(locale === "ar" ? b.nameAr : b.nameEn, b.flatCount).split(" · ")[1]}</span>
              </span>
              {b.isDefault && <span className="rounded-full bg-lilac px-2.5 py-[3px] text-12 font-bold text-indigo">{t.isDefault}</span>}
            </button>
          </form>
        ))}
      </section>

      <section className={card}>
        <Link href="/codes" className="flex items-center gap-2.5 border-b border-line py-2.5 text-ink no-underline">
          <span className="flex min-w-0 grow flex-col">
            <span className="truncate text-16 font-bold text-indigo">{t.accessCodes}</span>
            <span className="truncate text-12 text-muted">{t.codesSubtitle}</span>
          </span>
          <ChevronForward color="#7A7C9A" />
        </Link>
        <Link href="/projects" className="flex items-center gap-2.5 border-b border-line py-2.5 text-ink no-underline">
          <span className="flex min-w-0 grow flex-col">
            <span className="truncate text-16 font-bold text-indigo">{t.projects}</span>
            <span className="truncate text-12 text-muted">{t.projectsSubtitle}</span>
          </span>
          <ChevronForward color="#7A7C9A" />
        </Link>
        <Link href="/reports" className="flex items-center gap-2.5 border-b border-line py-2.5 text-ink no-underline">
          <span className="flex min-w-0 grow flex-col">
            <span className="truncate text-16 font-bold text-indigo">{t.reports}</span>
            <span className="truncate text-12 text-muted">{t.reportsSubtitle}</span>
          </span>
          <ChevronForward color="#7A7C9A" />
        </Link>
        <Link href="/fees" className="flex items-center gap-2.5 py-2.5 text-ink no-underline">
          <span className="flex min-w-0 grow flex-col">
            <span className="truncate text-16 font-bold text-indigo">{t.feesAndFunds}</span>
            <span className="truncate text-12 text-muted">{t.feeTypesSubtitle}</span>
          </span>
          <ChevronForward color="#7A7C9A" />
        </Link>
      </section>

      <section className={card}>
        <h2 className="m-0 pb-1.5 text-16 font-bold text-indigo">{t.account}</h2>
        <div className="flex items-center gap-2.5 border-t border-line py-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-2 text-16 font-bold text-white">
            {admin.name.slice(0, 1).toUpperCase()}
          </span>
          <span className="flex min-w-0 grow flex-col">
            <span className="truncate text-15 font-semibold">{admin.name}</span>
            <span className="truncate text-12 text-muted">{admin.dev ? t.devSession : t.signedInWithGoogle}</span>
          </span>
        </div>
        <div className="flex items-center justify-between border-t border-line py-2">
          <span className="text-15 font-semibold">{t.language}</span>
          <LangSwitch locale={locale} t={t} long />
        </div>
        <form action={signOut} className="border-t border-line">
          <button type="submit" className="w-full py-3 text-start text-15 font-semibold text-red-ink">
            {t.signOut}
          </button>
        </form>
      </section>
    </>
  );
}
