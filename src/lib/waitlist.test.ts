import { describe, expect, it } from "vitest";
import { waitingMatches, type Waiting } from "./waitlist";

const types = [{ id: "s", name: "Single", capacity: 1 }, { id: "d", name: "Double", capacity: 2 }];
const rooms = [{ id: "r1", number: "1", typeId: "s", inService: true }, { id: "r2", number: "2", typeId: "d", inService: true }, { id: "r3", number: "3", typeId: "d", inService: false }];
const ask = (over: Partial<Waiting> = {}): Waiting => ({ id: "w", guestName: "Abel", guestPhone: null, typeId: null, checkIn: "2026-12-26", checkOut: "2026-12-28", adults: 1, note: null, askedAt: "2026-12-20T08:00:00Z", ...over });
const taken = (roomId: string, checkIn: string, checkOut: string, status = "reserved") => ({ roomId, checkIn, checkOut, status });
const free = (w: Waiting, stays: ReturnType<typeof taken>[]) => waitingMatches([w], types, rooms, stays, "2026-12-24")[0].free.map((r) => r.number);

describe("the waiting list", () => {
  it("names the rooms free for all nights, never one out of service", () => {
    expect(free(ask(), [])).toEqual(["1", "2"]);
    expect(free(ask(), [taken("r1", "2026-12-27", "2026-12-29")])).toEqual(["2"]);
    expect(free(ask(), [taken("r1", "2026-12-25", "2026-12-26"), taken("r2", "2026-12-28", "2026-12-30")])).toEqual(["1", "2"]);
    expect(free(ask({ typeId: "d" }), [taken("r2", "2026-12-24", "2026-12-27", "in_house")])).toEqual([]);
  });

  it("offers rooms that sleep enough people first", () => {
    expect(free(ask({ adults: 2 }), [])).toEqual(["2", "1"]);
  });

  it("puts who asked first on top, cuts days that have begun, and drops days that are over", () => {
    const list = waitingMatches([ask({ id: "late", askedAt: "2026-12-22T08:00:00Z" }), ask({ id: "first", checkIn: "2026-12-23" }), ask({ id: "over", checkIn: "2026-12-22", checkOut: "2026-12-24" })], types, rooms, [], "2026-12-24");
    expect(list.map((w) => [w.id, w.checkIn])).toEqual([["first", "2026-12-24"], ["late", "2026-12-26"]]);
  });
});
