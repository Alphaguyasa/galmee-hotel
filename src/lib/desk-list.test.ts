import { describe, expect, it } from "vitest";
import { deskLists } from "./desk-list";

const stay = (status: string, checkIn: string, checkOut: string, room: string) => ({ status, checkIn, checkOut, room });
const today = "2026-12-22";

describe("deskLists", () => {
  const lists = deskLists(
    [
      stay("in_house", "2026-12-20", "2026-12-22", "102"),
      stay("in_house", "2026-12-15", "2026-12-20", "201"),
      stay("in_house", "2026-12-20", "2026-12-23", "103"),
      stay("in_house", "2026-12-20", "2026-12-22", "9"),
      stay("checked_out", "2026-12-20", "2026-12-22", "104"),
      stay("reserved", "2026-12-22", "2026-12-24", "105"),
      stay("reserved", "2026-12-21", "2026-12-24", "106"),
      stay("reserved", "2026-12-23", "2026-12-24", "107"),
      stay("reserved", "2026-12-24", "2026-12-25", "108"),
      stay("cancelled", "2026-12-22", "2026-12-24", "109"),
    ],
    today,
  );
  it("guests past their day first, then by room number", () => {
    expect(lists.leaving.map((s) => [s.room, s.late])).toEqual([["201", 2], ["9", 0], ["102", 0]]);
  });
  it("reservations for today and those who never came", () => {
    expect(lists.arriving.map((s) => [s.room, s.late])).toEqual([["106", 1], ["105", 0]]);
  });
  it("tomorrow's arrivals only", () => expect(lists.tomorrow.map((s) => s.room)).toEqual(["107"]));
});
