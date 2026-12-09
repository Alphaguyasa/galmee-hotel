import { gregorianToJdn, isEthiopianLeapYear, parseGregorian, toEthiopian, toGregorian } from "./ethiopian-date";
import { addDays } from "./room-board";

/** A stay as the forecast needs it: nights are [checkIn, checkOut). */
export type ForecastStay = { checkIn: string; checkOut: string; status: string };

export type ForecastFlag = "high" | "low";

export type ForecastWeek = {
  /** First night of the week (YYYY-MM-DD). */
  from: string;
  /** Last night of the week. */
  to: string;
  /** Share of room-nights already booked (reserved or in the house), 0..1. */
  booked: number;
  bookedNights: number;
  /** Share of room-nights used in the same Ethiopian week a year ago, or null without history. */
  lastYear: number | null;
  /** max(booked, lastYear × trend), 0..1. */
  forecast: number;
  flag: ForecastFlag | null;
};

export type OccupancyForecast = {
  weeks: ForecastWeek[];
  /** Recent 8 weeks against the same 8 weeks a year ago, clamped to [0.6, 1.6]; 1 when last year was empty. */
  trend: number;
  /** At least 6 months of stays: last-year numbers and "quiet week" flags are shown only then. */
  hasHistory: boolean;
};

export const HIGH_AT = 0.85;
export const LOW_AT = 0.35;
export const TREND_MIN = 0.6;
export const TREND_MAX = 1.6;
const HISTORY_DAYS = 182;
const TREND_DAYS = 56;

const pad = (n: number) => String(n).padStart(2, "0");
const jdn = (day: string) => gregorianToJdn(parseGregorian(day));

/** Room-nights of `stays` falling in [from, to). */
export function roomNights(stays: ForecastStay[], from: string, to: string): number {
  const a = jdn(from);
  const b = jdn(to);
  let nights = 0;
  for (const s of stays) {
    const start = Math.max(jdn(s.checkIn), a);
    const end = Math.min(jdn(s.checkOut), b);
    if (end > start) nights += end - start;
  }
  return nights;
}

/** The same Ethiopian calendar day one Ethiopian year earlier (Pagume 6 becomes Pagume 5). */
export function yearAgo(day: string): string {
  const e = toEthiopian(parseGregorian(day));
  const year = e.year - 1;
  const d = e.month === 13 && e.day === 6 && !isEthiopianLeapYear(year) ? 5 : e.day;
  const g = toGregorian({ year, month: e.month, day: d });
  return `${g.year}-${pad(g.month)}-${pad(g.day)}`;
}

/** Recent occupancy over last year's, clamped; 1 when there is nothing to compare with. */
export function trendFactor(recent: number, lastYear: number): number {
  if (!(lastYear > 0)) return 1;
  return Math.min(TREND_MAX, Math.max(TREND_MIN, recent / lastYear));
}

/**
 * Occupancy forecast for the next `weeks` weeks starting tonight:
 * forecast = max(already booked, same Ethiopian week last year × recent trend).
 * Weeks at 85% or more are flagged "high" (raise the rate); with history, weeks at
 * 35% or less are flagged "low" (share the booking link, offer long stays).
 */
export function occupancyForecast({
  stays,
  rooms,
  today,
  weeks = 12,
}: {
  stays: ForecastStay[];
  rooms: number;
  today: string;
  weeks?: number;
}): OccupancyForecast {
  if (rooms <= 0) return { weeks: [], trend: 1, hasHistory: false };
  const used = stays.filter((s) => s.status === "in_house" || s.status === "checked_out");
  const onHand = stays.filter((s) => s.status === "reserved" || s.status === "in_house");

  const earliest = used.reduce<string | null>((m, s) => (m === null || s.checkIn < m ? s.checkIn : m), null);
  const hasHistory = earliest !== null && earliest <= addDays(today, -HISTORY_DAYS);

  const share = (nights: number, days: number) => nights / (rooms * days);
  const recentFrom = addDays(today, -TREND_DAYS);
  const trend = trendFactor(
    share(roomNights(used, recentFrom, today), TREND_DAYS),
    share(roomNights(used, yearAgo(recentFrom), yearAgo(today)), jdn(yearAgo(today)) - jdn(yearAgo(recentFrom))),
  );

  const out: ForecastWeek[] = [];
  for (let k = 0; k < weeks; k++) {
    const from = addDays(today, 7 * k);
    const end = addDays(from, 7);
    const bookedNights = roomNights(onHand, from, end);
    const booked = share(bookedNights, 7);
    const lyFrom = yearAgo(from);
    const lyEnd = yearAgo(end);
    const lastYear = hasHistory ? share(roomNights(used, lyFrom, lyEnd), jdn(lyEnd) - jdn(lyFrom)) : null;
    const forecast = Math.min(1, Math.max(booked, lastYear === null ? 0 : lastYear * trend));
    const flag: ForecastFlag | null =
      forecast >= HIGH_AT ? "high" : hasHistory && forecast <= LOW_AT ? "low" : null;
    out.push({ from, to: addDays(end, -1), booked, bookedNights, lastYear, forecast, flag });
  }
  return { weeks: out, trend, hasHistory };
}
