import { describe, expect, it } from "vitest";
import { groupTotal, pickedRooms } from "./group-booking";
import { roomRef } from "@/server/room-ref";

describe("several rooms in one booking", () => {
  it("reads each room once with the people of its kind", () => {
    expect(pickedRooms([["guestName", "Abel"], ["room", "a:single"], ["room", "b:double"], ["room", "a:single"], ["adults-single", "1"], ["adults-double", "2"]])).toEqual([{ room: "a", adults: 1 }, { room: "b", adults: 2 }]);
  });
  it("refuses none, too many, and impossible numbers of people", () => {
    expect(pickedRooms([["guestName", "Abel"]])).toBeNull();
    expect(pickedRooms(Array.from({ length: 31 }, (_, i) => ["room", `${i}:x`] as [string, string]))).toBeNull();
    for (const n of ["0", "21", "1.5", "", "two"]) expect(pickedRooms([["room", "a:x"], ["adults-x", n]])).toBeNull();
  });
  it("adds up, unless a price is missing", () => {
    expect(groupTotal([{ total: 900.1 }, { total: 0.2 }])).toBe(900.3);
    expect(groupTotal([{ total: 900 }, { total: null }])).toBeNull();
  });
  it("gives the same reference for the same try and room, so sending twice books once", () => {
    const base = "0a673f54-800a-4930-aaa1-02d6934a2e03";
    expect(roomRef(base, "a")).toBe(roomRef(base, "a"));
    expect(roomRef(base, "a")).not.toBe(roomRef(base, "b"));
    expect(roomRef(base, "a")).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-a[0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});
