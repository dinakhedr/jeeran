import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronDown, HouseIcon, KeyIcon, PlusIcon } from "@/components/Icons";
import { LangSwitch } from "@/components/LangSwitch";
import { ScreenHeader } from "@/components/ScreenHeader";
import { Money } from "@/components/Money";
import { YearTabs } from "@/components/YearTabs";
import { deletePayment, reviewClaim } from "@/lib/actions/money";
import { currentBuilding } from "@/lib/building";
import { currentMonth, getYearGrid, getPaymentRows, getPendingClaims, getYearRange } from "@/lib/data";
import { amount, money, monthLabel } from "@/lib/format";
import { getI18n } from "@/lib/i18n";
import { month, monthNumber, yearOf } from "@/lib/ledger";
import { MonthCards, type MonthCard } from "./MonthCards";

export default async function PaymentsPage({ searchParams }: PageProps<"/payments">) {
  const [{ locale, t }, building] = await Promise.all([getI18n(), currentBuilding()]);
  if (!building) redirect("/more");
  const now = currentMonth();
  const thisYear = yearOf(now);
  // Next year too, so payments made ahead can be found.
  const years = [thisYear + 1, ...(await getYearRange(building))];
  const { y, m: tapped } = await searchParams;
  const year = years.includes(Number(y)) ? Number(y) : thisYear;
  const openMonth = typeof tapped === "string" && /^([1-9]|1[0-2])$/.test(tapped) ? month(year, Number(tapped)) : null;
  const [rows, flatList, claims] = await Promise.all([
    getPaymentRows(building, year),
    getYearGrid(building, year, now),
    getPendingClaims(building),
  ]);
  const when = (at: string) => {
    const d = new Date(at);
    const cairo = new Date(d.toLocaleString("en-US", { timeZone: "Africa/Cairo" }));
    return `${cairo.getDate()} ${t.monthsShort[cairo.getMonth()]} ${String(cairo.getHours()).padStart(2, "0")}:${String(cairo.getMinutes()).padStart(2, "0")}`;
  };
  // Ground first, going up, like the Flats screen.
  const flats = [...flatList].sort((a, b) => a.floorLevel - b.floorLevel || a.number - b.number);
  const total = rows.reduce((s, r) => s + r.amount, 0);
  // Every month of the year, January first.
  const months = Array.from({ length: 12 }, (_, i) => month(year, i + 1));
  const methodName = (m: string) => (m === "instapay" ? t.instapay : m === "cash" ? t.cash : t.unknownMethod);
  const day = (iso: string) => `${Number(iso.slice(8, 10))} ${t.monthsShort[Number(iso.slice(5, 7)) - 1]}`;

  const cards: MonthCard[] = months.map((m, i) => {
    const list = rows.filter((r) => r.month === m);
    // Before dues were tracked there is only the money received that month.
    const received = new Map<number, number>();
    for (const r of list) if (r.flat) received.set(r.flat, (received.get(r.flat) ?? 0) + r.amount);
    const tiles = flats.map((f) => {
      const x = f.months[i];
      const paid = x.charged ? x.paid : (received.get(f.number) ?? 0);
      return { ...f, paid, owed: x.owed, charged: x.charged, isPaid: x.owed <= 0.004 && paid > 0.004 };
    });
    const paidCount = tiles.filter((f) => f.isPaid).length;
    const owing = tiles.filter((f) => f.owed > 0.004);
    const settled = m <= now && tiles.some((f) => f.charged) && owing.length === 0 && tiles.every((f) => !f.charged || f.isPaid);
    return {
      key: m,
      name: t.months[i],
      title: monthLabel(m, t),
      total: list.reduce((s, r) => s + r.amount, 0),
      paidText: t.nPaid(paidCount),
      state: owing.length ? "owing" : settled ? "settled" : "plain",
      stateText: owing.length ? t.nNotPaid(owing.length) : settled ? t.allPaid : null,
      current: m === now,
      panel: (
        <>
          {owing.length > 0 && (
            <div className="flex items-center justify-between gap-2 rounded-xl bg-red-soft px-3 py-2.5 text-red-ink">
              <span className="truncate text-14 font-bold">{`${t.notPaid} · ${t.nFlats(owing.length)}`}</span>
              <Money value={owing.reduce((s, f) => s + f.owed, 0)} currency={t.currency} className="text-15 font-bold" currencyClassName="text-11 font-semibold" />
            </div>
          )}
          <div className="grid grid-cols-4 gap-2">
            {tiles.map((f) => {
              const late = f.owed > 0.004;
              const none = !f.charged && f.status === "empty";
              const style = late
                ? "bg-red-soft border-red-ink text-red-ink"
                : f.isPaid
                  ? "bg-indigo border-indigo text-white"
                  : none
                    ? "bg-lilac border-dashed border-past-line text-muted"
                    : "bg-white border-lilac-2 text-ink";
              const icon = late ? "#B3261E" : f.isPaid ? "#FFFFFF" : "#7A7C9A";
              return (
                <Link
                  key={f.id}
                  href={`/flats/${f.number}`}
                  className={`relative flex min-w-0 flex-col items-center gap-0.5 rounded-xl border-[1.5px] px-1 pt-[9px] pb-2 no-underline ${style}`}
                >
                  {f.status && f.status !== "empty" && (
                    <span className="absolute end-[5px] top-[5px] flex">{f.status === "rented" ? <KeyIcon color={icon} /> : <HouseIcon color={icon} />}</span>
                  )}
                  <span className="text-18 font-bold">{f.number}</span>
                  <span className={`text-12 font-semibold whitespace-nowrap ${late ? "" : f.isPaid ? "text-amber" : "text-faint"}`}>
                    {late || f.isPaid ? (
                      <>
                        {amount(late ? f.owed : f.paid)} <span className="text-11">{t.currency}</span>
                      </>
                    ) : (
                      "—"
                    )}
                  </span>
                </Link>
              );
            })}
          </div>
            {list.length > 0 && (
            <details className="group/list border-t border-line">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 py-3 text-14 font-bold text-indigo [&::-webkit-details-marker]:hidden">
                <span className="truncate">{`${t.paymentDetails} · ${t.nPayments(list.length)}`}</span>
                <ChevronDown color="#2B2D6E" className="shrink-0 transition-transform group-open/list:rotate-180" />
              </summary>
            {list.map((r) => {
              const covers =
                r.coversFrom !== null && r.coversTo !== null
                  ? t.coversRange(monthLabel(r.coversFrom, t, true), monthLabel(r.coversTo, t, true))
                  : null;
              const project = r.project ? (locale === "ar" ? r.project.ar : r.project.en) : null;
              // Allocated credit shows the day the money came in, not the month it was moved to.
              const received = r.creditPaidOn ? t.creditReceived(`${day(r.creditPaidOn)} ${r.creditPaidOn.slice(0, 4)}`) : null;
              const sub = [received ?? day(r.paidOn), project, received || r.method === "unknown" ? null : methodName(r.method), received ? null : covers].filter(Boolean).join(" · ");
              return (
                <details key={r.id} className="group border-t border-line">
                  <summary className="flex cursor-pointer list-none items-center gap-2.5 py-2.5 [&::-webkit-details-marker]:hidden">
                    <span className="flex min-w-0 grow flex-col">
                      <span className="truncate text-15 font-semibold">{r.flat ? t.flatN(r.flat) : "—"}</span>
                      <span className="truncate text-12 text-muted">{sub}</span>
                    </span>
                    <span className="shrink-0 whitespace-nowrap text-14 font-bold text-green-ink">{money(r.amount, t, locale)}</span>
                    <ChevronDown color="#7A7C9A" className="shrink-0 transition-transform group-open:rotate-180" />
                  </summary>
                  <div className="flex flex-col gap-2 pb-3 text-13 text-muted">
                    {r.payer && <span className="truncate">{`${t.paidBy}: ${r.payer}`}</span>}
                    {r.note && <span>{r.note}</span>}
                    <div className="flex items-center gap-2">
                      {r.flat && (
                        <Link href={`/flats/${r.flat}`} className="rounded-xl bg-lilac px-3 py-2 text-13 font-bold text-indigo no-underline">
                          {t.flatN(r.flat)}
                        </Link>
                      )}
                      {r.creditPaidOn ? null : r.source !== "import" ? (
                        <form action={deletePayment}>
                          <input type="hidden" name="id" value={r.id} />
                          <input type="hidden" name="back" value={`/payments?y=${year}&m=${monthNumber(m)}`} />
                          <button type="submit" className="rounded-xl bg-red-soft px-3 py-2 text-13 font-bold text-red-ink">
                            {t.deletePayment}
                          </button>
                        </form>
                      ) : (
                        <span className="text-12 text-faint">{t.fromSheet}</span>
                      )}
                    </div>
                  </div>
                </details>
              );
            })}
            </details>
            )}
        </>
      ),
    };
  });

  return (
    <>
      <ScreenHeader title={t.payments} subtitle={`${year} · ${money(total, t, locale)}`}>
        <Link
          href="/payments/new"
          className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-indigo px-3 text-14 font-bold whitespace-nowrap text-white no-underline"
        >
          <PlusIcon size={15} />
          {t.recordPayment}
        </Link>
        <LangSwitch locale={locale} t={t} />
      </ScreenHeader>
      {claims.length > 0 && (
        <section className="flex flex-col gap-2.5 rounded-[18px] border-[1.5px] border-amber bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="m-0 truncate text-16 font-bold text-indigo">{t.waitingForYou}</h2>
            <span className="flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full bg-amber px-2 text-14 font-bold text-indigo">
              {claims.length}
            </span>
          </div>
          {claims.map((c) => (
            <div key={c.id} className="flex flex-col gap-2.5 border-t border-line pt-2.5">
              <div className="flex items-center gap-2.5">
                <span className="flex min-w-0 grow flex-col">
                  <span className="truncate text-15 font-bold">{[t.flatN(c.flat), c.payer].filter(Boolean).join(" · ")}</span>
                  <span className="truncate text-12 text-muted">
                    {[
                      when(c.at),
                      c.project ? (locale === "ar" ? c.project.ar : c.project.en) : null,
                      c.coversFrom !== null && c.coversTo !== null
                        ? t.coversRange(monthLabel(c.coversFrom, t, true), monthLabel(c.coversTo, t, true))
                        : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
                <span className="shrink-0 whitespace-nowrap text-16 font-bold text-indigo">{money(c.amount, t, locale)}</span>
              </div>
              <div className="flex gap-2">
                {(["confirm", "reject"] as const).map((d) => (
                  <form key={d} action={reviewClaim} className="flex grow basis-0">
                    <input type="hidden" name="id" value={c.id} />
                    <input type="hidden" name="decision" value={d} />
                    <input type="hidden" name="back" value={`/payments?y=${year}`} />
                    <button
                      type="submit"
                      className={`h-10 w-full rounded-xl text-14 font-bold ${d === "confirm" ? "bg-indigo text-white" : "bg-red-soft text-red-ink"}`}
                    >
                      {d === "confirm" ? t.confirm : t.reject}
                    </button>
                  </form>
                ))}
              </div>
            </div>
          ))}
        </section>
      )}
      <YearTabs years={years} current={year} base="/payments" />
      <MonthCards
        // Another year, or coming back to a month, starts from that month.
        key={`${year}-${openMonth}`}
        cards={cards}
        currency={t.currency}
        closeLabel={t.close}
        initial={openMonth}
      />
    </>
  );
}
