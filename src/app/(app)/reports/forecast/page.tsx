import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowDown, ArrowUp } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { StatusBadge } from "@/components/galmee/status-badge";
import { buttonVariants } from "@/components/ui/button";
import type { Locale } from "@/i18n/config";
import { formatEthiopianDate } from "@/lib/ethiopian-date";
import { HIGH_AT, LOW_AT, type ForecastWeek } from "@/lib/occupancy-forecast";
import { addisToday } from "@/lib/room-board";
import { cn } from "@/lib/utils";
import { getOccupancyForecast } from "@/server/dal/hotel";
import { getSession } from "@/server/dal/session";

const pct = (share: number) => Math.round(share * 100);

/** Bar drawn as SVG attributes (no inline styles under the CSP), with the two flag lines. */
function ForecastBar({ week, label }: { week: ForecastWeek; label: string }) {
  const value = pct(week.forecast);
  const booked = pct(week.booked);
  return (
    <svg viewBox="0 0 100 6" preserveAspectRatio="none" className="h-3 w-full" role="img" aria-label={label}>
      <rect x="0" y="0" width="100" height="6" rx="1.5" className="fill-muted" />
      <rect x="0" y="0" width={value} height="6" rx="1.5" className="fill-primary/35" />
      <rect x="0" y="0" width={booked} height="6" rx="1.5" className="fill-primary" />
      <line x1={pct(LOW_AT)} x2={pct(LOW_AT)} y1="0" y2="6" className="stroke-foreground/40" strokeWidth="0.5" />
      <line x1={pct(HIGH_AT)} x2={pct(HIGH_AT)} y1="0" y2="6" className="stroke-foreground/40" strokeWidth="0.5" />
    </svg>
  );
}

/** Next 12 weeks: rooms already booked, last year's same Ethiopian week, and the forecast. */
export default async function ForecastPage() {
  const { profile } = await getSession();
  if (profile.role === "staff") redirect("/");
  const today = addisToday();
  const [forecast, t, locale] = await Promise.all([
    getOccupancyForecast(today),
    getTranslations("forecast"),
    getLocale() as Promise<Locale>,
  ]);
  const short = (d: string) => formatEthiopianDate(d, locale, { withEra: false });
  const trendPct = Math.round((forecast.trend - 1) * 100);

  return (
    <div className="grid gap-4 md:max-w-2xl">
      <div className="grid gap-2">
        <h1 className="text-[1.5625rem] leading-tight font-bold">{t("title")}</h1>
        <p className="text-sm text-muted-foreground">{t("hint")}</p>
        {forecast.hasHistory ? (
          <p className="num text-sm">
            {trendPct === 0 ? t("trendSame") : t(trendPct > 0 ? "trendUp" : "trendDown", { percent: Math.abs(trendPct) })}
          </p>
        ) : (
          <p className="rounded-md bg-muted p-3 text-sm">{t("noHistory")}</p>
        )}
        <p className="text-sm text-muted-foreground">{t("legend")}</p>
      </div>

      {forecast.weeks.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("noRooms")}</p>
      ) : (
        <ol className="grid gap-2">
          {forecast.weeks.map((w) => {
            const range = t("range", { from: short(w.from), to: short(w.to) });
            return (
              <li key={w.from} className="grid gap-2 rounded-lg border border-border bg-card p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-semibold">{range}</h2>
                  {w.flag === "high" ? (
                    <StatusBadge tone="warn" icon={ArrowUp}>
                      {t("busy")}
                    </StatusBadge>
                  ) : w.flag === "low" ? (
                    <StatusBadge tone="neutral" icon={ArrowDown}>
                      {t("quiet")}
                    </StatusBadge>
                  ) : null}
                </div>
                <ForecastBar week={w} label={t("forecastShort", { percent: pct(w.forecast) })} />
                <p className="num text-sm text-muted-foreground">
                  {t("booked", { percent: pct(w.booked), nights: w.bookedNights })}
                  {w.lastYear !== null ? ` · ${t("lastYear", { percent: pct(w.lastYear) })}` : ""}
                  {" · "}
                  <span className="font-semibold text-foreground">{t("forecastShort", { percent: pct(w.forecast) })}</span>
                </p>
                {w.flag ? <p className="text-sm">{t(w.flag === "high" ? "busyHint" : "quietHint")}</p> : null}
              </li>
            );
          })}
        </ol>
      )}

      <div className="flex flex-wrap gap-2">
        <Link href="/reports/seasons" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "bg-card")}>
          {t("seasons")}
        </Link>
        <Link href="/settings/rates" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "bg-card")}>
          {t("rates")}
        </Link>
        <Link href="/reports" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "bg-card")}>
          {t("back")}
        </Link>
      </div>
    </div>
  );
}
