import Link from "next/link";
import { redirect } from "next/navigation";
import { ErrorNote } from "@/components/Form";
import { ChevronForward } from "@/components/Icons";
import { LangSwitch } from "@/components/LangSwitch";
import { Money } from "@/components/Money";
import { SavedNotice } from "@/components/Notice";
import { cancelClaim, claimPaid, residentSignOut } from "@/lib/actions/resident";
import { money, monthLabel } from "@/lib/format";
import { getI18n } from "@/lib/i18n";
import { requireResident } from "@/lib/resident";
import { getResidentHome } from "@/lib/resident-data";

export default async function ResidentHome({ searchParams }: PageProps<"/me">) {
  const r = await requireResident();
  const { locale, t } = await getI18n();
  const home = await getResidentHome(r);
  if (!home) redirect("/sign-in");
  const { saved, error } = await searchParams;
  const b = home.building;
  const firstName = r.name.split(/\s+/)[0];
  const roleName = r.role === "owner" ? t.owner : t.tenant;
  const optionLabel = { "1": t.oneMonth, "3": t.threeMonths, all: t.restOfYear };
  const opts = home.claim.options;
  const errorText = error === "tooManyClaims" ? t.tooManyClaims : error ? t.claimFailed : undefined;

  return (
    <>
      <div className="flex items-center gap-2.5">
        <div className="flex min-w-0 grow flex-col">
          <h1 className="m-0 truncate text-22 font-bold text-indigo">{t.hi(firstName)}</h1>
          <span className="truncate text-13 text-muted">{t.residentLine(r.flatNumber, roleName, locale === "ar" ? b.nameAr : b.nameEn)}</span>
        </div>
        <LangSwitch locale={locale} t={t} />
      </div>

      {saved === "claim" && <SavedNotice text={t.claimSent} />}
      <ErrorNote text={errorText} />

      <section className="flex flex-col gap-3 rounded-[22px] bg-indigo px-[18px] py-4 text-white">
        <div className="flex flex-col gap-1">
          <span className="text-14 text-lilac-2">{t.unpaid}</span>
          <Money value={home.unpaid} currency={t.currency} className="text-32 font-bold text-amber" currencyClassName="text-15 font-semibold text-amber" />
        </div>

        {opts.length > 0 ? (
          <form action={claimPaid} className="flex flex-col gap-3">
            <span className="text-13 text-lilac-2">{t.payFor}</span>
            <div className="flex gap-1.5" role="radiogroup">
              {opts.map((o, i) => (
                <label
                  key={o.key}
                  className="flex min-w-0 grow basis-0 cursor-pointer flex-col items-center gap-0.5 rounded-xl bg-white/10 px-1 py-2 has-[:checked]:bg-white has-[:checked]:text-indigo"
                >
                  <input type="radio" name="choice" value={o.key} defaultChecked={i === 0} className="sr-only" />
                  <span className="truncate text-13 font-semibold">{optionLabel[o.key]}</span>
                  <span className="truncate text-15 font-bold">{money(o.amount, t, locale)}</span>
                </label>
              ))}
            </div>
            <div className="flex gap-2">
              {b.instapayLink ? (
                <a
                  href={b.instapayLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex h-12 grow basis-0 items-center justify-center rounded-2xl bg-amber text-15 font-bold text-indigo no-underline"
                >
                  {t.payWithInstapay}
                </a>
              ) : (
                <span className="flex h-12 grow basis-0 items-center justify-center rounded-2xl bg-white/10 text-13 text-lilac-2">{t.noInstapay}</span>
              )}
              <button type="submit" className="h-12 grow basis-0 rounded-2xl border-[1.5px] border-white/40 text-15 font-bold text-white">
                {t.iPaid}
              </button>
            </div>
            <span className="text-12 text-lilac-2">{t.iPaidHint}</span>
          </form>
        ) : (
          <span className="text-14 font-semibold text-lilac-2">{t.paidUp}</span>
        )}
      </section>

      {home.pending.length > 0 && (
        <section className="flex flex-col gap-2 rounded-[18px] border-[1.5px] border-amber bg-white p-4">
          <h2 className="m-0 text-15 font-bold text-indigo">{t.waitingConfirm}</h2>
          {home.pending.map((p) => (
            <div key={p.id} className="flex items-center gap-2.5 border-t border-line pt-2">
              <span className="flex min-w-0 grow flex-col">
                <span className="truncate text-15 font-bold">{money(p.amount, t, locale)}</span>
                {p.coversFrom !== null && p.coversTo !== null && (
                  <span className="truncate text-12 text-muted">{t.coversRange(monthLabel(p.coversFrom, t, true), monthLabel(p.coversTo, t, true))}</span>
                )}
              </span>
              <form action={cancelClaim}>
                <input type="hidden" name="id" value={p.id} />
                <button type="submit" className="rounded-xl bg-lilac px-3 py-2 text-13 font-bold text-indigo">
                  {t.cancel}
                </button>
              </form>
            </div>
          ))}
        </section>
      )}

      {home.tenants.length > 0 && (
        <section className="flex flex-col gap-1 rounded-[18px] bg-white p-4">
          <span className="text-13 font-semibold text-muted">{t.currentTenant}</span>
          {home.tenants.map((n) => (
            <span key={n} className="truncate text-16 font-bold">
              {n}
            </span>
          ))}
        </section>
      )}

      <section className="flex flex-col gap-2.5 rounded-[18px] bg-white p-4">
        <Link href="/me/building" className="flex items-center justify-between gap-2 no-underline">
          <h2 className="m-0 truncate text-16 font-bold text-indigo">{t.buildingAccounts}</h2>
          <span className="flex shrink-0 items-center gap-1 text-13 font-semibold text-indigo">
            {t.seeExpenses}
            <ChevronForward size={14} color="#2B2D6E" />
          </span>
        </Link>
        <div className="flex gap-2">
          <div className="flex min-w-0 grow basis-0 flex-col gap-1 rounded-2xl bg-lilac px-3 py-2.5">
            <span className="truncate text-12 text-muted">{t.buildingBalance}</span>
            <Money value={home.balance} currency={t.currency} className="text-19 font-bold text-indigo" currencyClassName="text-12 font-semibold text-indigo" />
          </div>
          <div className="flex min-w-0 grow basis-0 flex-col gap-1 rounded-2xl bg-lilac px-3 py-2.5">
            <span className="truncate text-12 text-muted">{t.spentIn(home.year)}</span>
            <Money value={home.spentThisYear} currency={t.currency} className="text-19 font-bold text-indigo" currencyClassName="text-12 font-semibold text-indigo" />
          </div>
        </div>
      </section>

      <form action={residentSignOut} className="flex justify-center pt-1">
        <button type="submit" className="px-3 py-2 text-14 font-semibold text-red-ink">
          {t.signOut}
        </button>
      </form>
    </>
  );
}
