import { describe, expect, it } from "vitest";
import { toGregorian } from "./ethiopian-date";
import { occupancyForecast, roomNights, trendFactor, yearAgo, type ForecastStay } from "./occupancy-forecast";
import { addDays } from "./room-board";

const TODAY = "2026-12-09"; // Hidar 30, 2019
const many = (count: number, checkIn: string, checkOut: string, status: string): ForecastStay[] =>
  Array.from({ length: count }, () => ({ checkIn, checkOut, status }));
const iso = (e: { year: number; month: number; day: number }) => {
  const g = toGregorian(e);
  return `${g.year}-${String(g.month).padStart(2, "0")}-${String(g.day).padStart(2, "0")}`;
};

describe("roomNights", () => {
  it("counts only the nights inside the window", () => {
    const stays = [
      { checkIn: "2026-12-01", checkOut: "2026-12-05", status: "checked_out" }, // 2 nights in window
      { checkIn: "2026-12-03", checkOut: "2026-12-04", status: "checked_out" }, // 1
      { checkIn: "2026-12-06", checkOut: "2026-12-09", status: "reserved" }, // outside
    ];
    expect(roomNights(stays, "2026-12-03", "2026-12-06")).toBe(3);
  });
});

describe("yearAgo", () => {
  it("goes back one Ethiopian year, same month and day", () => {
    expect(yearAgo(TODAY)).toBe(iso({ year: 2018, month: 3, day: 30 }));
    expect(yearAgo(iso({ year: 2019, month: 1, day: 17 }))).toBe(iso({ year: 2018, month: 1, day: 17 })); // Meskel
  });

  it("turns Pagume 6 into Pagume 5 when last year had no 6th", () => {
    expect(yearAgo(iso({ year: 2019, month: 13, day: 6 }))).toBe(iso({ year: 2018, month: 13, day: 5 }));
  });
});

describe("trendFactor", () => {
  it("is recent over last year, clamped to [0.6, 1.6]", () => {
    expect(trendFactor(0.6, 0.5)).toBeCloseTo(1.2);
    expect(trendFactor(0.9, 0.3)).toBe(1.6);
    expect(trendFactor(0.1, 0.5)).toBe(0.6);
  });

  it("is 1 when last year was empty", () => {
    expect(trendFactor(0.7, 0)).toBe(1);
  });
});

describe("occupancyForecast", () => {
  const lyWeekFrom = yearAgo(TODAY);
  const lyWeekEnd = yearAgo(addDays(TODAY, 7));
  const history = [
    // Same Ethiopian week last year: 8 of 10 rooms every night.
    ...many(8, lyWeekFrom, lyWeekEnd, "checked_out"),
    // The 8 weeks before today, last year: 4 rooms every night.
    ...many(4, yearAgo(addDays(TODAY, -56)), lyWeekFrom, "checked_out"),
  ];

  it("reproduces max(booked, last year × trend) and flags busy and quiet weeks", () => {
    const stays = [
      ...history,
      ...many(6, addDays(TODAY, -56), TODAY, "checked_out"), // recent: 6 rooms → trend 0.6/0.4 = 1.5
      ...many(2, addDays(TODAY, 7), addDays(TODAY, 14), "reserved"), // week 2: 2 rooms booked
    ];
    const f = occupancyForecast({ stays, rooms: 10, today: TODAY, weeks: 3 });
    expect(f.hasHistory).toBe(true);
    expect(f.trend).toBeCloseTo(1.5);

    const [w0, w1, w2] = f.weeks;
    expect(w0.from).toBe(TODAY);
    expect(w0.to).toBe(addDays(TODAY, 6));
    expect(w0.lastYear).toBeCloseTo(0.8);
    expect(w0.forecast).toBe(1); // 0.8 × 1.5 = 1.2, capped at full
    expect(w0.flag).toBe("high");

    expect(w1.lastYear).toBe(0);
    expect(w1.bookedNights).toBe(14);
    expect(w1.forecast).toBeCloseTo(0.2);
    expect(w1.flag).toBe("low");

    expect(w2.forecast).toBe(0);
    expect(w2.flag).toBe("low");
  });

  it("clamps a strong recent trend to 1.6", () => {
    const stays = [...history, ...many(10, addDays(TODAY, -56), TODAY, "in_house")];
    const f = occupancyForecast({ stays, rooms: 10, today: TODAY, weeks: 1 });
    expect(f.trend).toBe(1.6); // 1.0 / 0.4 = 2.5
  });

  it("clamps a weak recent trend to 0.6 and keeps bookings on hand as the floor", () => {
    const stays = [
      ...history,
      ...many(1, addDays(TODAY, -56), TODAY, "checked_out"), // 0.1 / 0.4 = 0.25
      ...many(6, TODAY, addDays(TODAY, 7), "reserved"),
    ];
    const f = occupancyForecast({ stays, rooms: 10, today: TODAY, weeks: 1 });
    expect(f.trend).toBe(0.6);
    // last year 0.8 × 0.6 = 0.48, booked 0.6 → 0.6
    expect(f.weeks[0].forecast).toBeCloseTo(0.6);
    expect(f.weeks[0].flag).toBeNull();
  });

  it("without 6 months of stays uses bookings only and never calls a week quiet", () => {
    const stays = [
      ...many(3, addDays(TODAY, -30), TODAY, "checked_out"),
      ...many(9, TODAY, addDays(TODAY, 7), "reserved"),
    ];
    const f = occupancyForecast({ stays, rooms: 10, today: TODAY, weeks: 2 });
    expect(f.hasHistory).toBe(false);
    expect(f.weeks[0]).toMatchObject({ lastYear: null, flag: "high" });
    expect(f.weeks[0].forecast).toBeCloseTo(0.9);
    expect(f.weeks[1]).toMatchObject({ lastYear: null, forecast: 0, flag: null });
  });

  it("ignores cancelled stays and no-shows", () => {
    const stays = many(10, TODAY, addDays(TODAY, 7), "cancelled").concat(many(10, TODAY, addDays(TODAY, 7), "no_show"));
    expect(occupancyForecast({ stays, rooms: 10, today: TODAY, weeks: 1 }).weeks[0].forecast).toBe(0);
  });

  it("returns nothing for a hotel without rooms", () => {
    expect(occupancyForecast({ stays: history, rooms: 0, today: TODAY }).weeks).toEqual([]);
  });
});
