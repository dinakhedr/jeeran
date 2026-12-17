import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { LangSwitch } from "@/components/LangSwitch";
import { SavedNotice } from "@/components/Notice";
import { ScreenHeader } from "@/components/ScreenHeader";
import { currentBuilding } from "@/lib/building";
import { getCodeList } from "@/lib/data";
import { getI18n } from "@/lib/i18n";
import { CodeRow } from "./CodeRow";

export default async function CodesPage({ searchParams }: PageProps<"/codes">) {
  const [{ locale, t }, building] = await Promise.all([getI18n(), currentBuilding()]);
  if (!building) redirect("/more");
  const { saved } = await searchParams;
  const flats = await getCodeList(building);
  const h = await headers();
  const signInUrl = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}/sign-in`;
  const floors = [...new Map(flats.map((f) => [f.level, f])).values()].sort((a, b) => a.level - b.level);

  return (
    <>
      <ScreenHeader title={t.accessCodes} subtitle={t.codesSubtitle} backHref="/flats" backLabel={t.back}>
        <LangSwitch locale={locale} t={t} />
      </ScreenHeader>
      {saved === "stopped" && <SavedNotice text={t.codeStopped} />}
      <p className="m-0 rounded-[14px] bg-lilac px-3.5 py-2.5 text-13 text-muted">{t.codesHint}</p>
      {floors.map((fl) => (
        <section key={fl.level} className="flex flex-col gap-1 rounded-[18px] bg-white px-4 pt-3.5 pb-1.5">
          <h2 className="m-0 text-13 font-bold text-muted">{locale === "ar" ? fl.floorAr : fl.floorEn}</h2>
          {flats
            .filter((f) => f.level === fl.level)
            .map((f) => (
              <div key={f.number} className="flex flex-col">
                <span className="pt-2 text-16 font-bold text-indigo">{t.flatN(f.number)}</span>
                {f.people.length === 0 && <span className="pb-2 text-13 text-faint">{t.noPeople}</span>}
                {f.people.map((p) => (
                  <CodeRow
                    key={`${p.role}-${p.contactId}`}
                    locale={locale}
                    flat={f.number}
                    contactId={p.contactId}
                    role={p.role}
                    name={p.name}
                    hasPhone={p.hasPhone}
                    codeSince={p.codeSince}
                    lastUsed={p.lastUsed}
                    active={p.active}
                    signInUrl={signInUrl}
                  />
                ))}
              </div>
            ))}
        </section>
      ))}
    </>
  );
}
