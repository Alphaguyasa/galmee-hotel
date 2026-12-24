import { describe, expect, it } from "vitest";
import { roomLines } from "./booking-proforma";

const bill = (roomTypeName: string, checkOut: string, nightlyRate = 900) => ({ roomTypeName, checkIn: "2026-12-30", checkOut, nightlyRate });

describe("lines of a proforma for rooms that are booked", () => {
  it("puts rooms of one kind, length and price on one line, over the new year too", () => {
    expect(roomLines([bill("Double", "2027-01-02"), bill("Single", "2027-01-02", 650.5), bill("Double", "2027-01-02")])).toEqual([
      { roomTypeName: "Double", nights: 3, rooms: 2, perRoom: 2700 },
      { roomTypeName: "Single", nights: 3, rooms: 1, perRoom: 1951.5 },
    ]);
  });

  it("keeps another price or another length apart, and leaves a free room out", () => {
    expect(roomLines([bill("Double", "2027-01-02"), bill("Double", "2027-01-01"), bill("Double", "2027-01-02", 800), bill("Double", "2027-01-02", 0)]).map((l) => l.perRoom)).toEqual([2700, 1800, 2400]);
  });
});
