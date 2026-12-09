import Link from "next/link";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { buttonVariants } from "@/components/ui/button";
import type { Locale } from "@/i18n/config";
import { ETHIOPIAN_MONTHS, formatEthiopianDate, parseGregorian, toEthiopian } from "@/lib/ethiopian-date";
import { heatLevel } from "@/lib/heat-calendar";
import { addisToday } from "@/lib/room-board";
import { cn } from "@/lib/utils";
import { getHeatYear } from "@/server/dal/hotel";
import { getSession } from "@/server/dal/session";

const LEVEL_CLASS = ["bg-muted", "bg-primary/20", "bg-primary/45", "bg-primary/70", "bg-primary"] as const;
const LEVEL_LABEL = ["levelNone", "levelLow", "levelMid", "levelHigh", "levelFull"] as const;
const pct = (share: number | null) => (share === null ? null : Math.round(share * 100));

/** Season heat calendar: how full every night of an Ethiopian year was, and the weeks around the holidays. */
export default async function SeasonsPage({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  const { profile } = await getSession();
  if (profile.role === "staff") redirect("/");
  const { year: yearParam } = await searchParams;
  const today = addisToday();
  const thisYear = toEthiopian(parseGregorian(today)).year;
  const asked = Number(yearParam);
  const year = Number.isInteger(asked) && asked >= thisYear - 10 && asked <= thisYear ? asked : thisYear;

  const [heat, t, locale] = await Promise.all([getHeatYear(year, today), getTranslations("seasons"), getLocale() as Promise<Locale>]);
  const months = ETHIOPIAN_MONTHS[locale];
  const best = [...heat.holidays].filter((h) => h.around !== null).sort((a, b) => (b.around ?? 0) - (a.around ?? 0));

  return (
    <div className="grid gap-5 md:max-w-3xl">
      <div className="grid gap-2">
        <h1 className="text-[1.5625rem] leading-tight font-bold">{t("title", { year })}</h1>
        <p className="text-sm text-muted-foreground">{t("hint")}</p>
        <nav className="flex flex-wrap gap-2" aria-label={t("yearNav")}>
          <Link href={`/reports/seasons?year=${year - 1}`} prefetch={false} className={cn(buttonVariants({ variant: "outline" }), "bg-card")}>
            {t("year", { year: year - 1 })}
          </Link>
          {year < thisYear ? (
            <Link href={`/reports/seasons?year=${year + 1}`} prefetch={false} className={cn(buttonVariants({ variant: "outline" }), "bg-card")}>
              {t("year", { year: year + 1 })}
            </Link>
          ) : null}
        </nav>
        {heat.average !== null ? (
          <p className="num font-semibold">{t("average", { percent: pct(heat.average) ?? 0 })}</p>
        ) : (
          <p className="text-sm text-muted-foreground">{t("empty")}</p>
        )}
      </div>

      <section aria-labelledby="holidays" className="grid gap-2">
        <h2 id="holidays" className="font-semibold">{t("holidaysTitle")}</h2>
        <ul className="grid gap-1 text-sm">
          {best.length === 0 ? <li className="text-muted-foreground">{t("holidaysLater")}</li> : null}
          {best.map((h) => (
            <li key={h.key} className="num flex flex-wrap justify-between gap-x-3 rounded-md border border-border bg-card px-3 py-2">
              <span>
                <span className="font-medium">{t(`holidays.${h.key}`)}</span>{" "}
                <span className="text-muted-foreground">{formatEthiopianDate(h.date, locale, { withEra: false })}</span>
              </span>
              <span className="font-semibold">{t("around", { percent: pct(h.around) ?? 0 })}</span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="grid" className="grid gap-2">
        <h2 id="grid" className="font-semibold">{t("gridTitle")}</h2>
        <div className="grid gap-1" role="img" aria-label={t("gridLabel", { year })}>
          {heat.months.map((m) => (
            <div key={m.month} className="grid grid-cols-[4.5rem_repeat(30,minmax(0,1fr))] items-center gap-px">
              <span className="truncate pe-1 text-xs">{months[m.month - 1]}</span>
              {m.cells.map((c) => (
                <span
                  key={c.day}
                  title={`${formatEthiopianDate(c.date, locale, { withEra: false })}: ${c.share === null ? "—" : `${pct(c.share)}%`}`}
                  className={cn(
                    "h-4 rounded-[2px]",
                    c.share === null ? "border border-dashed border-border" : LEVEL_CLASS[heatLevel(c.share)],
                  )}
                />
              ))}
            </div>
          ))}
        </div>
        <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground" aria-label={t("legend")}>
          {LEVEL_CLASS.map((cls, i) => (
            <li key={cls} className="flex items-center gap-1">
              <span className={cn("inline-block size-3 rounded-[2px]", cls)} aria-hidden />
              {t(LEVEL_LABEL[i])}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="months" className="grid gap-2">
        <h2 id="months" className="font-semibold">{t("monthsTitle")}</h2>
        <dl className="num grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-3">
          {heat.months.map((m) => (
            <div key={m.month} className="flex justify-between gap-2 border-b border-border py-1">
              <dt>{months[m.month - 1]}</dt>
              <dd className="font-semibold">{m.average === null ? "—" : `${pct(m.average)}%`}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="flex flex-wrap gap-2">
        <Link href="/reports/forecast" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "bg-card")}>
          {t("forecast")}
        </Link>
        <Link href="/settings/rates" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "bg-card")}>
          {t("rates")}
        </Link>
      </div>
    </div>
  );
}
