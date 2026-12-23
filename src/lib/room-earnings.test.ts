import { describe, expect, it } from "vitest";
import { roomEarnings, type EarningStay } from "./room-earnings";

const stay = (roomTypeId: string, source: string, checkIn: string, checkOut: string, nightlyRate: number, finalRoomTotal: number | null = null): EarningStay => ({ roomTypeId, source, checkIn, checkOut, nightlyRate, finalRoomTotal });
const rooms = [{ typeId: "single", inService: true }, { typeId: "single", inService: true }, { typeId: "double", inService: true }, { typeId: "suite", inService: false }];

describe("what the rooms earned", () => {
  it("counts only the nights inside the days asked for", () => {
    const r = roomEarnings([stay("single", "phone", "2026-12-18", "2026-12-22", 500), stay("double", "website", "2026-12-25", "2026-12-29", 900.5), stay("double", "phone", "2026-12-10", "2026-12-20", 900)], rooms, "2026-12-20", "2026-12-26");
    expect(r.types).toEqual([
      { key: "double", nights: 2, earned: 1801, perNight: 900.5, rooms: 1, capacity: 7 },
      { key: "single", nights: 2, earned: 1000, perNight: 500, rooms: 2, capacity: 14 },
    ]);
    expect(r).toMatchObject({ nights: 4, earned: 2801, capacity: 21 });
    expect(r.sources.map((s) => [s.key, s.nights])).toEqual([["website", 2], ["phone", 2]]);
  });
  it("uses the billed total of a closed stay, spread over its nights", () => {
    const r = roomEarnings([stay("single", "phone", "2026-12-20", "2026-12-23", 500, 1000)], rooms, "2026-12-22", "2026-12-22");
    expect(r.earned).toBe(333.33);
  });
  it("shows a kind of room nobody slept in, and one out of use only when somebody did", () => {
    expect(roomEarnings([], rooms, "2026-12-22", "2026-12-22").types.map((t) => t.key)).toEqual(["double", "single"]);
    expect(roomEarnings([stay("suite", "phone", "2026-12-22", "2026-12-23", 100)], rooms, "2026-12-22", "2026-12-22").types[0]).toMatchObject({ key: "suite", rooms: 0, capacity: 0, nights: 1 });
  });
});
