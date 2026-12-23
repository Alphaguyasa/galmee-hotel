import Link from "next/link";
import { EthDayField } from "@/components/galmee/eth-day-field";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { PrintButton } from "@/components/hotel/print-button";
import { Button, buttonVariants } from "@/components/ui/button";
import type { Locale } from "@/i18n/config";
import { formatEthiopianDate } from "@/lib/ethiopian-date";
import { formatBirr } from "@/lib/money";
import { currentEthiopianMonth, ethiopianMonthDates, shiftEthiopianMonth } from "@/lib/report-range";
import { addisToday } from "@/lib/room-board";
import { statementPeriod } from "@/lib/statement";
import { cn } from "@/lib/utils";
import { getGuest, getStatement } from "@/server/dal/hotel";
import { countsForCustomer } from "@/lib/galmee/repayment-void";
import { getStatementMarks } from "@/server/dal/repayment-voids";
import { getSession } from "@/server/dal/session";
import { registerDaySchema, uuidParam } from "@/server/validation";

/**
 * Statement of account for a guest or company on credit, for a chosen period, printed on A4
 * (the end-of-month paper a company's accountant asks for before paying).
 */
export default async function StatementPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  if (!uuidParam.safeParse(id).success) notFound();
  const today = addisToday();
  const pick = (v: string | undefined) => (registerDaySchema.safeParse(v).success ? (v as string) : "");
  let from = pick(query.from);
  let to = pick(query.to);
  if (from && to && to < from) [from, to] = [to, from];

  // The guest is not given a payment written down by mistake together with the line that takes it back.
  const marks = await getStatementMarks(id);
  const [guest, statement, { tenant }, t, locale] = await Promise.all([
    getGuest(id),
    getStatement(id, (line) => !countsForCustomer(marks?.get(line))),
    getSession(),
    getTranslations("statement"),
    getLocale() as Promise<Locale>,
  ]);
  if (!guest) notFound();

  const addisDay = (at: string) => addisToday(new Date(at));
  const period = statementPeriod(statement.lines, from, to, addisDay);
  const birr = (n: number) => formatBirr(n, locale);
  const eth = (d: string) => formatEthiopianDate(d, locale, { withEra: false });
  const staysById = new Map(guest.stays.map((s) => [s.id, s]));

  const thisMonth = currentEthiopianMonth(today);
  const months = [0, -1].flatMap((delta) => {
    const range = ethiopianMonthDates(shiftEthiopianMonth(thisMonth, delta), today);
    return range ? [{ delta, ...range }] : [];
  });
  const href = (f: string, tt: string) => {
    const q = new URLSearchParams();
    if (f) q.set("from", f);
    if (tt) q.set("to", tt);
    const s = q.toString();
    return `/guests/${id}/statement${s ? `?${s}` : ""}`;
  };
  const periodLabel = from || to ? t("period", { from: from ? eth(from) : t("start"), to: eth(to || today) }) : t("allTime");

  return (
    <div className="grid gap-4">
      <div className="grid gap-3 print:hidden">
        <Link href={`/guests/${id}`} className="inline-flex min-h-12 w-fit items-center text-sm font-semibold text-primary">
          {t("back", { name: guest.name })}
        </Link>
        <h1 className="text-[1.5625rem] leading-tight font-bold">{t("title")}</h1>
        <p className="text-sm text-muted-foreground">{t("hint")}</p>
        <nav className="flex flex-wrap gap-2" aria-label={t("choose")}>
          {months.map((m) => (
            <Link
              key={m.delta}
              href={href(m.from, m.to)}
              prefetch={false}
              aria-current={from === m.from && to === m.to ? "true" : undefined}
              className={cn(buttonVariants({ variant: from === m.from && to === m.to ? "default" : "outline" }), from === m.from && to === m.to ? "" : "bg-card")}
            >
              {m.delta === 0 ? t("thisMonth") : t("lastMonth")}
            </Link>
          ))}
          <Link
            href={href("", "")}
            prefetch={false}
            aria-current={!from && !to ? "true" : undefined}
            className={cn(buttonVariants({ variant: !from && !to ? "default" : "outline" }), !from && !to ? "" : "bg-card")}
          >
            {t("allTime")}
          </Link>
        </nav>
        <form className="grid max-w-md gap-3" action={`/guests/${id}/statement`}>
          <EthDayField name="from" label={t("from")} lang={locale} defaultValue={from} max={today} today={today} required={false} />
          <EthDayField name="to" label={t("to")} lang={locale} defaultValue={to} max={today} today={today} required={false} />
          <Button type="submit" variant="outline" className="justify-self-start bg-card">
            {t("show")}
          </Button>
        </form>
        <PrintButton label={t("print")} />
      </div>

      <section
        className="statement-a4 grid max-w-3xl gap-4 rounded-lg border border-border bg-card p-4 print:max-w-none print:rounded-none print:border-0 print:p-0"
        aria-labelledby="statement-title"
      >
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-lg font-semibold">{tenant.name}</p>
            <h2 id="statement-title" className="font-semibold">
              {t("printTitle")}
            </h2>
          </div>
          <div className="text-sm sm:text-right">
            <p className="font-semibold">{guest.name}</p>
            {guest.phone ? <p className="num">{guest.phone}</p> : null}
            <p>{periodLabel}</p>
            <p className="text-muted-foreground print:text-black">{t("printedOn", { date: formatEthiopianDate(today, locale) })}</p>
          </div>
        </header>

        <div className="overflow-x-auto print:overflow-visible" role="region" aria-labelledby="statement-title" tabIndex={0}>
          <table className="w-full min-w-[30rem] border-collapse text-sm print:min-w-0 print:text-[10pt]">
            <thead>
              <tr className="border-b-2 border-foreground text-left align-bottom">
                <th scope="col" className="p-1.5">{t("date")}</th>
                <th scope="col" className="p-1.5">{t("details")}</th>
                <th scope="col" className="p-1.5 text-right">{t("charged")}</th>
                <th scope="col" className="p-1.5 text-right">{t("paid")}</th>
                <th scope="col" className="p-1.5 text-right">{t("balance")}</th>
              </tr>
            </thead>
            <tbody>
              {from ? (
                <tr className="border-b border-border">
                  <td className="p-1.5" />
                  <td className="min-w-[11rem] p-1.5 italic">{t("opening")}</td>
                  <td className="p-1.5" />
                  <td className="p-1.5" />
                  <td className="num p-1.5 text-right whitespace-nowrap">{birr(period.opening)}</td>
                </tr>
              ) : null}
              {period.lines.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-3 text-center text-muted-foreground">
                    {t("empty")}
                  </td>
                </tr>
              ) : (
                period.lines.map((l, i) => {
                  const stay = l.stayId ? staysById.get(l.stayId) : undefined;
                  return (
                    <tr key={i} className="border-b border-border align-top break-inside-avoid">
                      <td className="num p-1.5 whitespace-nowrap">{eth(addisDay(l.at))}</td>
                      <td className="min-w-[11rem] p-1.5">
                        {l.reopened
                          ? t("reopened")
                          : l.type === "repayment"
                          ? t("payment")
                          : stay
                            ? t("stayLine", { room: stay.roomNumber, from: eth(stay.checkIn), to: eth(stay.checkOut) })
                            : t("credit")}
                      </td>
                      <td className="num p-1.5 text-right whitespace-nowrap">{l.type === "debt" ? birr(l.amount) : ""}</td>
                      <td className="num p-1.5 text-right whitespace-nowrap">{l.type === "repayment" ? birr(l.amount) : ""}</td>
                      <td className="num p-1.5 text-right whitespace-nowrap">{birr(l.balanceAfter)}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-foreground font-semibold">
                <td className="p-1.5" />
                <td className="p-1.5">{t("totals")}</td>
                <td className="num p-1.5 text-right whitespace-nowrap">{birr(period.charged)}</td>
                <td className="num p-1.5 text-right whitespace-nowrap">{birr(period.paid)}</td>
                <td className="num p-1.5 text-right whitespace-nowrap">{birr(period.closing)}</td>
              </tr>
            </tfoot>
          </table>
        </div>

        <p className="text-base font-semibold">
          {period.closing > 0 ? t("due", { amount: birr(period.closing) }) : t("settled")}
        </p>
        {to && to < today && statement.balance !== period.closing ? (
          <p className="text-sm">{t("nowOwes", { amount: birr(statement.balance) })}</p>
        ) : null}
        <div className="mt-8 grid grid-cols-2 gap-8 text-sm">
          <p className="border-t border-foreground pt-1">{t("signHotel")}</p>
          <p className="border-t border-foreground pt-1">{t("signGuest")}</p>
        </div>
      </section>
    </div>
  );
}
