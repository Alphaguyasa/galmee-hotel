import { describe, expect, it } from "vitest";
import { askedDays, offers, type RoomForOffer } from "./free-rooms";
import type { RoomTypeRatesDTO } from "./rate-plans";
import { addDays } from "./room-board";

const plan = (id: string, rate: number, isDefault = true, from: string | null = null, to: string | null = null) => ({ id, name: id, rate, isDefault, active: true, seasonFrom: from, seasonTo: to });
const groups: RoomTypeRatesDTO[] = [
  { typeId: "single", typeName: "Single", plans: [plan("usual", 600.5), plan("Timket", 900, false, "2027-01-17", "2027-01-20")] },
  { typeId: "double", typeName: "Double", plans: [plan("usual", 400)] },
  { typeId: "suite", typeName: "Suite", plans: [] },
];
const types = [{ id: "single", name: "Single", capacity: 1 }, { id: "double", name: "Double", capacity: 2 }, { id: "suite", name: "Suite", capacity: 4 }, { id: "empty", name: "Empty", capacity: 1 }];
const room = (id: string, number: string, typeId: string, inService = true): RoomForOffer => ({ id, number, typeId, inService });
const rooms = [room("a", "10", "single"), room("b", "9", "single"), room("c", "20", "double"), room("d", "21", "double", false), room("e", "30", "suite")];
const stay = (roomId: string, checkIn: string, checkOut: string, status = "reserved") => ({ roomId, checkIn, checkOut, status });

describe("which rooms are free, and for how much", () => {
  it("offers rooms free for every night, by number, with the total", () => {
    const o = offers(types, rooms, [stay("c", "2026-12-20", "2026-12-24", "in_house")], groups, "2026-12-24", "2026-12-26");
    expect(o.map((x) => [x.typeName, x.free.map((r) => r.number), x.nightly, x.total])).toEqual([["Double", ["20"], 400, 800], ["Single", ["9", "10"], 600.5, 1201], ["Suite", ["30"], null, null]]);
  });
  it("says how many nights are possible when a kind is taken later", () => {
    const [last] = offers(types, rooms, [stay("c", "2026-12-27", "2026-12-29")], groups, "2026-12-24", "2026-12-28").slice(-1);
    expect(last).toMatchObject({ typeName: "Double", free: [], nightsPossible: 3, inService: 1 });
    const taken = offers(types, rooms, [stay("c", "2026-12-23", "2026-12-25")], groups, "2026-12-24", "2026-12-28").at(-1)!;
    expect(taken.nightsPossible).toBe(0);
  });
  it("uses the season rate of the first night, and ignores guests who left early", () => {
    const o = offers(types, rooms, [stay("a", "2027-01-10", "2027-01-30", "checked_out")], groups, "2027-01-18", "2027-01-19");
    expect(o.find((x) => x.typeId === "single")).toMatchObject({ nightly: 900, season: "Timket", total: 900 });
    expect(o.find((x) => x.typeId === "single")!.free).toHaveLength(2);
  });
  it("reads the days asked for", () => {
    const at = (a?: string, b?: string) => Object.values(askedDays(a, b, "2026-12-23", addDays));
    expect(at("2026-12-25", "2026-12-28")).toEqual(["2026-12-25", "2026-12-28"]);
    expect(at("2026-12-01", "2026-12-02")).toEqual(["2026-12-23", "2026-12-24"]);
    expect(at("2026-12-25", "2026-12-25")).toEqual(["2026-12-25", "2026-12-26"]);
    expect(at("2026-12-25", "2027-12-25")).toEqual(["2026-12-25", "2027-02-23"]);
    expect(at("nonsense", undefined)).toEqual(["2026-12-23", "2026-12-24"]);
  });
});
