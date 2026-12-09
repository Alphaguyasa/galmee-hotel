import { gregorianToJdn, isEthiopianLeapYear, jdnToGregorian, toGregorian, ethiopianToJdn } from "./ethiopian-date";
import type { ForecastStay } from "./occupancy-forecast";

export type HeatCell = {
  /** Ethiopian day of the month. */
  day: number;
  /** Gregorian date (YYYY-MM-DD). */
  date: string;
  /** Share of rooms used that night, or null for nights still to come. */
  share: number | null;
};

export type HeatMonth = { month: number; cells: HeatCell[]; average: number | null };

export type HolidayKey = "enkutatash" | "meskel" | "genna" | "timket" | "adwa";

export type HeatHoliday = {
  key: HolidayKey;
  date: string;
  /** Average occupancy of the three nights before, the night of, and the three after. */
  around: number | null;
};

export type HeatYear = { year: number; months: HeatMonth[]; holidays: HeatHoliday[]; average: number | null };

/** Fixed-date holidays in the Ethiopian calendar (month, day). Genna moves to Tahsas 28 after a leap year. */
const HOLIDAYS: { key: HolidayKey; month: number; day: number }[] = [
  { key: "enkutatash", month: 1, day: 1 },
  { key: "meskel", month: 1, day: 17 },
  { key: "genna", month: 4, day: 29 },
  { key: "timket", month: 5, day: 11 },
  { key: "adwa", month: 6, day: 23 },
];

const pad = (n: number) => String(n).padStart(2, "0");
const isoOf = (jdn: number) => {
  const g = jdnToGregorian(jdn);
  return `${g.year}-${pad(g.month)}-${pad(g.day)}`;
};
const jdnOf = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  return gregorianToJdn({ year: y, month: m, day: d });
};

/** First night (inclusive) and end (exclusive) of an Ethiopian year, as Gregorian dates. */
export function ethiopianYearRange(year: number): { from: string; to: string } {
  return { from: isoOf(ethiopianToJdn({ year, month: 1, day: 1 })), to: isoOf(ethiopianToJdn({ year: year + 1, month: 1, day: 1 })) };
}

/**
 * Night-by-night occupancy for one Ethiopian year, laid out by Ethiopian month and day,
 * with month averages and how full the hotel was around each fixed holiday. Only stays
 * that really happened count (in the house or checked out); nights after `today` are null.
 */
export function heatYear({
  stays,
  rooms,
  year,
  today,
}: {
  stays: ForecastStay[];
  rooms: number;
  year: number;
  today: string;
}): HeatYear {
  const { from, to } = ethiopianYearRange(year);
  const start = jdnOf(from);
  const end = jdnOf(to);
  const last = jdnOf(today) - 1; // tonight is not over yet
  const used = new Map<number, number>();
  for (const s of stays) {
    if (s.status !== "in_house" && s.status !== "checked_out") continue;
    const a = Math.max(jdnOf(s.checkIn), start);
    const b = Math.min(jdnOf(s.checkOut), end);
    for (let j = a; j < b; j++) used.set(j, (used.get(j) ?? 0) + 1);
  }
  const shareOn = (j: number): number | null =>
    rooms > 0 && j <= last && j >= start && j < end ? Math.min(1, (used.get(j) ?? 0) / rooms) : null;
  const avg = (values: (number | null)[]) => {
    const known = values.filter((v): v is number => v !== null);
    return known.length ? known.reduce((s, v) => s + v, 0) / known.length : null;
  };

  const months: HeatMonth[] = [];
  for (let month = 1; month <= 13; month++) {
    const days = month < 13 ? 30 : isEthiopianLeapYear(year) ? 6 : 5;
    const cells: HeatCell[] = [];
    for (let day = 1; day <= days; day++) {
      const j = ethiopianToJdn({ year, month, day });
      cells.push({ day, date: isoOf(j), share: shareOn(j) });
    }
    months.push({ month, cells, average: avg(cells.map((c) => c.share)) });
  }

  const holidays = HOLIDAYS.map(({ key, month, day }) => {
    const d = key === "genna" && isEthiopianLeapYear(year - 1) ? 28 : day;
    const j = ethiopianToJdn({ year, month, day: d });
    const around = avg([-3, -2, -1, 0, 1, 2, 3].map((k) => shareOn(j + k)));
    const g = toGregorian({ year, month, day: d });
    return { key, date: `${g.year}-${pad(g.month)}-${pad(g.day)}`, around };
  });

  return { year, months, holidays, average: avg(months.flatMap((m) => m.cells.map((c) => c.share))) };
}

/** Shade step for a cell: 0 empty … 4 full (80% or more). */
export function heatLevel(share: number): 0 | 1 | 2 | 3 | 4 {
  if (share >= 0.8) return 4;
  if (share >= 0.6) return 3;
  if (share >= 0.4) return 2;
  if (share > 0) return 1;
  return 0;
}
