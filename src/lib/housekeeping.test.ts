import { describe, expect, it } from "vitest";
import { housekeepingSheet, roomsToFix, type HkRoom, type HkStay } from "./housekeeping";

const room = (id: string, dirty = false, inService = true): HkRoom => ({ id, number: id, typeName: "Double", inService, dirty });
const stay = (roomId: string, checkIn: string, checkOut: string, status: string): HkStay => ({ roomId, checkIn, checkOut, status });
const today = "2026-12-15";

describe("housekeepingSheet", () => {
  const rows = housekeepingSheet(
    [room("101"), room("102", true), room("103"), room("104", true), room("105"), room("106"), room("107", true, false), room("110")],
    [
      stay("101", "2026-12-13", today, "checked_out"), // left this morning
      stay("102", "2026-12-12", today, "in_house"), stay("102", today, "2026-12-17", "reserved"), // turnover
      stay("103", "2026-12-14", "2026-12-18", "in_house"), // stays on
      stay("105", today, "2026-12-16", "reserved"), // arrival in a clean empty room: nothing to do
      stay("106", "2026-12-10", today, "cancelled"),
      stay("110", "2026-12-14", today, "in_house"), // still to leave
    ],
    today,
  );

  it("puts rooms needed for today's arrivals first, then departures, dirty rooms, stay-overs", () => {
    expect(rows.map((r) => [r.number, r.task])).toEqual([
      ["102", "readyForArrival"], ["101", "afterDeparture"], ["110", "afterDeparture"], ["104", "clean"], ["103", "stayover"],
    ]);
  });

  it("keeps a room on the sheet whose guest should have left before today and is still in it", () => {
    const late = housekeepingSheet([{ id: "a", number: "1", typeName: "Twin", inService: true, dirty: false }], [{ roomId: "a", checkIn: "2026-12-01", checkOut: "2026-12-05", status: "in_house" }], today);
    expect(late.map((r) => [r.task, r.departed])).toEqual([["afterDeparture", false]]);
  });
  it("says whether the guest has already left, and skips rooms out of service", () => {
    expect(rows.find((r) => r.number === "101")?.departed).toBe(true);
    expect(rows.find((r) => r.number === "110")?.departed).toBe(false);
    expect(rows.some((r) => r.number === "107")).toBe(false);
  });
});

describe("rooms to repair", () => {
  it("lists those with a note, by room number", () => {
    const rooms = [{ number: "12", toFix: "Tap leaks" }, { number: "3", toFix: null }, { number: "7", toFix: "No light" }];
    expect(roomsToFix(rooms)).toEqual([{ number: "7", toFix: "No light" }, { number: "12", toFix: "Tap leaks" }]);
  });
});
