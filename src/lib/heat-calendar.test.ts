import { describe, expect, it } from "vitest";
import { ethiopianYearRange, heatLevel, heatYear } from "./heat-calendar";

describe("ethiopianYearRange", () => {
  it("runs from Meskerem 1 to the next Meskerem 1", () => {
    expect(ethiopianYearRange(2018)).toEqual({ from: "2025-09-11", to: "2026-09-11" });
    expect(ethiopianYearRange(2019)).toEqual({ from: "2026-09-11", to: "2027-09-12" }); // 2019 has Pagume 6
  });
});

describe("heatYear", () => {
  const year = heatYear({
    rooms: 4,
    year: 2018,
    today: "2026-12-09",
    stays: [
      // Meskel 2018 is 2025-09-27: 4 rooms for the 3 nights before and after.
      ...Array.from({ length: 4 }, () => ({ checkIn: "2025-09-24", checkOut: "2025-10-01", status: "checked_out" })),
      // One room every night of Tahsas 2018 (2025-12-10 .. 2026-01-08).
      { checkIn: "2025-12-10", checkOut: "2026-01-09", status: "checked_out" },
      // Never arrived or cancelled: ignored.
      { checkIn: "2025-12-10", checkOut: "2026-01-09", status: "no_show" },
      { checkIn: "2025-12-10", checkOut: "2026-01-09", status: "reserved" },
    ],
  });

  it("lays the year out by Ethiopian month, 30 days each and 5 in Pagume", () => {
    expect(year.months).toHaveLength(13);
    expect(year.months[0].cells[0]).toMatchObject({ day: 1, date: "2025-09-11" });
    expect(year.months[12].cells).toHaveLength(5);
  });

  it("counts real stays only, night by night", () => {
    const meskerem = year.months[0];
    expect(meskerem.cells[16]).toMatchObject({ day: 17, date: "2025-09-27", share: 1 });
    expect(meskerem.cells[0].share).toBe(0);
    expect(year.months[3].average).toBeCloseTo(0.25); // Tahsas: one of four rooms
    expect(year.months[3].cells.every((c) => c.share === 0.25)).toBe(true);
  });

  it("averages the week around each holiday", () => {
    const meskel = year.holidays.find((h) => h.key === "meskel")!;
    expect(meskel.date).toBe("2025-09-27");
    expect(meskel.around).toBe(1);
    const genna = year.holidays.find((h) => h.key === "genna")!;
    expect(genna.date).toBe("2026-01-07");
    expect(genna.around).toBeCloseTo((5 * 0.25) / 7); // the stay ends on the night of Jan 8
  });

  it("leaves tonight and later nights empty", () => {
    const now = heatYear({ rooms: 4, year: 2019, today: "2026-12-09", stays: [] });
    const hidar = now.months[2];
    expect(hidar.cells[28]).toMatchObject({ date: "2026-12-08", share: 0 });
    expect(hidar.cells[29]).toMatchObject({ date: "2026-12-09", share: null });
    expect(now.months[12].cells).toHaveLength(6);
    expect(now.months[12].average).toBeNull();
  });

  it("puts Genna on Tahsas 28 in the year after a leap year", () => {
    const y = heatYear({ rooms: 1, year: 2016, today: "2030-01-01", stays: [] });
    expect(y.holidays.find((h) => h.key === "genna")!.date).toBe("2024-01-07");
  });

  it("has no numbers for a hotel without rooms", () => {
    expect(heatYear({ rooms: 0, year: 2018, today: "2026-12-09", stays: [] }).average).toBeNull();
  });
});

describe("heatLevel", () => {
  it("steps at 0, any, 40, 60 and 80 percent", () => {
    expect([0, 0.1, 0.4, 0.6, 0.79, 0.8, 1].map(heatLevel)).toEqual([0, 1, 2, 3, 3, 4, 4]);
  });
});
