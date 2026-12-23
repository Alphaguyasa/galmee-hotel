import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, BedDouble } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { EmptyState } from "@/components/galmee/empty-state";
import { MoneySummaryCard } from "@/components/galmee/money-summary-card";
import type { Locale } from "@/i18n/config";
import { formatEthiopianDate } from "@/lib/ethiopian-date";
import { formatBirr } from "@/lib/money";
import { ethiopianMonthDates, formatEthiopianMonth, parseEthiopianMonth, parseReportRange, reportRangeDates } from "@/lib/report-range";
import { addisToday } from "@/lib/room-board";
import { roomEarnings } from "@/lib/room-earnings";
import { listEarningStays, listOfferRooms } from "@/server/dal/hotel";
import { getSession } from "@/server/dal/session";

/** Which kinds of rooms and which ways of booking bring the money, for the same days as the report it is opened from. */
export default async function RoomEarningsPage({ searchParams }: { searchParams: Promise<{ range?: string; month?: string }> }) {
  const params = await searchParams;
  const { profile } = await getSession();
  if (profile.role === "staff") redirect("/");
  const today = addisToday();
  const month = parseEthiopianMonth(params.month);
  const monthDates = month ? ethiopianMonthDates(month, today) : null;
  const range = parseReportRange(params.range);
  const { from, to } = monthDates ?? reportRangeDates(range, today);
  const back = month && monthDates ? `month=${formatEthiopianMonth(month)}` : `range=${range}`;
  const [stays, { types, rooms }, t, tStay, locale] = await Promise.all([
    listEarningStays(from, to),
    listOfferRooms(),
    getTranslations("roomEarnings"),
    getTranslations("stay"),
    getLocale() as Promise<Locale>,
  ]);
  const report = roomEarnings(stays, rooms, from, to);
  const money = (n: number) => formatBirr(n, locale);
  const day = (d: string) => formatEthiopianDate(d, locale, { withEra: false });
  const share = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);
  const typeName = (id: string) => types.find((x) => x.id === id)?.name ?? "";

  return (
    <div className="grid max-w-2xl grid-cols-1 gap-5">
      <Link href={`/reports?${back}`} className="flex h-12 items-center gap-2 justify-self-start text-sm text-primary">
        <ArrowLeft className="size-4" aria-hidden />
        {t("back")}
      </Link>
      <div className="grid gap-1">
        <h1 className="text-[1.5625rem] leading-tight font-bold">{t("title")}</h1>
        <p className="num text-sm">{from === to ? day(from) : `${day(from)} – ${day(to)}`}</p>
        <p className="text-sm text-muted-foreground">{t("hint")}</p>
      </div>
      {report.types.length === 0 ? (
        <EmptyState icon={BedDouble} message={t("noRooms")} />
      ) : (
        <>
          <div className="grid gap-2 sm:grid-cols-2">
            <MoneySummaryCard label={t("earned")} figure={money(report.earned)} sub={t("nights", { count: report.nights })} />
            <MoneySummaryCard label={t("perNight")} figure={money(report.nights > 0 ? Math.round((report.earned * 100) / report.nights) / 100 : 0)} size="md" />
          </div>
          <section className="grid gap-2" aria-labelledby="types">
            <h2 id="types" className="text-lg font-semibold">{t("byType")}</h2>
            <ul className="divide-y rounded-md border bg-card">
              {report.types.map((x) => (
                <li key={x.key} className="grid gap-1.5 p-3">
                  <Line name={typeName(x.key)} amount={money(x.earned)} />
                  <Bar percent={share(x.nights, x.capacity)} />
                  <p className="num flex flex-wrap justify-between gap-x-3 text-sm text-muted-foreground">
                    <span>{x.capacity > 0 ? t("filled", { percent: share(x.nights, x.capacity), nights: x.nights, all: x.capacity }) : t("nights", { count: x.nights })}</span>
                    {x.nights > 0 ? <span>{t("eachNight", { amount: money(x.perNight) })}</span> : null}
                  </p>
                </li>
              ))}
            </ul>
          </section>
          {report.sources.length > 0 ? (
            <section className="grid gap-2" aria-labelledby="sources">
              <h2 id="sources" className="text-lg font-semibold">{t("bySource")}</h2>
              <ul className="divide-y rounded-md border bg-card">
                {report.sources.map((x) => (
                  <li key={x.key} className="grid gap-1.5 p-3">
                    <Line name={tStay.has(`sources.${x.key}`) ? tStay(`sources.${x.key}`) : tStay("sources.other")} amount={money(x.earned)} />
                    <Bar percent={share(x.earned, report.earned)} />
                    <p className="num flex flex-wrap justify-between gap-x-3 text-sm text-muted-foreground">
                      <span>{t("part", { percent: share(x.earned, report.earned) })}</span>
                      <span>{t("nights", { count: x.nights })}</span>
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}

function Line({ name, amount }: { name: string; amount: string }) {
  return (
    <p className="flex items-baseline justify-between gap-3">
      <span className="min-w-0 font-semibold break-words">{name}</span>
      <span className="num shrink-0 font-bold">{amount}</span>
    </p>
  );
}

/** Drawn as an SVG: the content policy refuses inline widths. The figure stands in words beside it. */
function Bar({ percent }: { percent: number }) {
  return (
    <svg viewBox="0 0 100 4" preserveAspectRatio="none" className="h-2 w-full rounded-full" aria-hidden>
      <rect width="100" height="4" className="fill-muted" />
      <rect width={Math.min(percent, 100)} height="4" className="fill-primary" />
    </svg>
  );
}
