import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronForward, PlusIcon } from "@/components/Icons";
import { LangSwitch } from "@/components/LangSwitch";
import { ScreenHeader } from "@/components/ScreenHeader";
import { currentBuilding } from "@/lib/building";
import { money } from "@/lib/format";
import { getI18n } from "@/lib/i18n";
import { listProjects } from "@/lib/project-data";
import { ProgressBar, StatusBadge } from "./bits";

export default async function ProjectsPage() {
  const [{ locale, t }, building] = await Promise.all([getI18n(), currentBuilding()]);
  if (!building) redirect("/more");
  const projects = await listProjects(building);

  return (
    <>
      <ScreenHeader title={t.projects} subtitle={t.projectsSubtitle} backHref="/more" backLabel={t.back}>
        <LangSwitch locale={locale} t={t} />
      </ScreenHeader>

      {projects.length === 0 && <p className="m-0 rounded-[18px] bg-white px-4 py-5 text-center text-15 text-muted">{t.noProjects}</p>}

      {projects.map((p) => (
        <Link key={p.id} href={`/projects/${p.id}`} className="flex flex-col gap-2.5 rounded-[18px] bg-white p-4 text-ink no-underline">
          <div className="flex items-center gap-2.5">
            <span className="flex min-w-0 grow flex-col">
              <span className="truncate text-17 font-bold text-indigo">{locale === "ar" ? p.nameAr : p.nameEn}</span>
              <span className="truncate text-12 text-muted">{t.collectedOf(money(p.collected, t, locale), money(p.total, t, locale))}</span>
            </span>
            <StatusBadge status={p.status} label={t.projectStatus[p.status]} />
            <ChevronForward color="#7A7C9A" />
          </div>
          <ProgressBar value={p.collected} total={p.total} />
        </Link>
      ))}

      <Link
        href="/projects/new"
        className="flex h-[52px] items-center justify-center gap-2 rounded-2xl border-[1.5px] border-dashed border-indigo-2 text-16 font-bold text-indigo no-underline"
      >
        <PlusIcon size={16} />
        {t.addProject}
      </Link>
    </>
  );
}
