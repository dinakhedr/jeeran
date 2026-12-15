import { BottomNav } from "@/components/BottomNav";
import { getI18n } from "@/lib/i18n";
import { requireResident } from "@/lib/resident";

export default async function ResidentLayout({ children }: LayoutProps<"/me">) {
  const r = await requireResident();
  const { t } = await getI18n();
  return (
    <>
      <main className="flex grow flex-col gap-3 px-4 pt-3.5 pb-4">{children}</main>
      <BottomNav
        items={[
          { href: "/me", label: t.home, icon: "home", exact: true },
          { href: "/me/payments", label: t.myPayments, icon: "payments" },
          // Tenants don't see projects.
          ...(r.role === "owner" ? [{ href: "/me/projects", label: t.projects, icon: "projects" as const }] : []),
          { href: "/me/building", label: t.building, icon: "flats" },
        ]}
      />
    </>
  );
}
