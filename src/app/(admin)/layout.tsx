import { BottomNav } from "@/components/BottomNav";
import { requireAdmin } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";

export default async function AdminLayout({ children }: LayoutProps<"/">) {
  await requireAdmin();
  const { t } = await getI18n();
  return (
    <>
      <main className="flex grow flex-col gap-3 px-4 pt-3.5 pb-4">{children}</main>
      <BottomNav
        items={[
          { href: "/", label: t.home, icon: "home" },
          { href: "/flats", label: t.flats, icon: "flats" },
          { href: "/payments", label: t.payments, icon: "payments" },
          { href: "/expenses", label: t.expenses, icon: "expenses" },
          { href: "/more", label: t.more, icon: "more" },
        ]}
      />
    </>
  );
}
