import { describe, expect, it } from "vitest";
import { dueToLeave, roomsArriving, roomsLeaving, type TogetherRoom } from "./rooms-together";

const room = (roomNumber: string, over: Partial<TogetherRoom> = {}): TogetherRoom => ({ id: roomNumber, roomNumber, checkIn: "2026-12-24", checkOut: "2026-12-26", status: "reserved", balance: 0, ...over });
const ids = (rooms: TogetherRoom[]) => rooms.map((r) => r.id);

describe("rooms of one guest together", () => {
  it("lets in the booked rooms whose day has come, by room number", () => {
    const rooms = [room("12"), room("2"), room("3", { checkIn: "2026-12-25" }), room("4", { status: "in_house" }), room("5", { checkIn: "2026-12-23" })];
    expect(ids(roomsArriving(rooms, "2026-12-24"))).toEqual(["2", "5", "12"]);
  });

  it("closes only rooms that are paid to the cent; owing and overpaid ones stay apart", () => {
    const rooms = [room("1", { status: "in_house" }), room("2", { status: "in_house", balance: 0.01 }), room("3", { status: "in_house", balance: -50 }), room("4"), room("5", { status: "in_house", balance: 1e-9 })];
    const { ready, unsettled } = roomsLeaving(rooms);
    expect(ids(ready)).toEqual(["1", "5"]);
    expect(ids(unsettled)).toEqual(["2", "3"]);
  });

  it("ticks the rooms whose last day has come", () => {
    expect(dueToLeave([room("1", { checkOut: "2026-12-24" }), room("2", { checkOut: "2026-12-23" }), room("3")], "2026-12-24")).toEqual(["1", "2"]);
  });
});
