import { describe, expect, it } from "vitest";
import { groupBill, type RoomBill } from "./group-bill";

const room = (roomNumber: string, more: Partial<RoomBill> = {}): RoomBill => ({ id: roomNumber, roomNumber, roomTypeName: "Single", checkIn: "2026-12-20", checkOut: "2026-12-22", nights: 2, nightlyRate: 500.1, room: 1000.2, charges: 0, paid: 0, balance: 1000.2, ...more });

describe("one bill for all rooms of a guest", () => {
  it("adds up every column to the cent, rooms in order", () => {
    const b = groupBill([room("10", { charges: 0.1, paid: 500.3, balance: 500 }), room("9"), room("9", { id: "later", checkIn: "2026-12-22" })]);
    expect(b.rooms.map((r) => r.id)).toEqual(["9", "later", "10"]);
    expect(b).toMatchObject({ room: 3000.6, charges: 0.1, paid: 500.3, balance: 2500.4 });
  });
  it("adds up to nothing without rooms", () => {
    expect(groupBill([])).toEqual({ rooms: [], room: 0, charges: 0, paid: 0, balance: 0 });
  });
});
