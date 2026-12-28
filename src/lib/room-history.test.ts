import { describe, expect, it } from "vitest";
import { hadRoomOn, nightsBetween, roomSpans, type HistoryStay, withStillHere } from "./room-history";

const day = (at: string) => new Date(Date.parse(at) + 3 * 3_600_000).toISOString().slice(0, 10);
const stay = (id: string, over: Partial<HistoryStay> = {}): HistoryStay => ({
  id, roomId: "r1", status: "checked_out", checkIn: "2026-12-01", checkOut: "2026-12-05", checkedInAt: "2026-12-01T10:00:00Z", checkedOutAt: "2026-12-05T07:00:00Z", ...over,
});

describe("roomSpans", () => {
  it("lists the guests of a room, newest first, with the day they really left", () => {
    expect(roomSpans("r1", [stay("a", { checkedOutAt: "2026-12-04T07:00:00Z" }), stay("b", { checkIn: "2026-12-10", checkOut: "2026-12-12", status: "in_house", checkedOutAt: null })], [], day)).toEqual([
      { stayId: "b", from: "2026-12-10", to: "2026-12-12" },
      { stayId: "a", from: "2026-12-01", to: "2026-12-04" },
    ]);
  });
  it("gives each room only the nights slept in it when a guest changed rooms", () => {
    const s = stay("a", { roomId: "r2" });
    const moves = [{ stayId: "a", at: "2026-12-03T09:00:00Z", from: "r1", to: "r2" }];
    expect(roomSpans("r1", [s], moves, day)).toEqual([{ stayId: "a", from: "2026-12-01", to: "2026-12-03" }]);
    expect(roomSpans("r2", [s], moves, day)).toEqual([{ stayId: "a", from: "2026-12-03", to: "2026-12-05" }]);
  });
  it("follows a guest who came back to his first room", () => {
    const moves = [
      { stayId: "a", at: "2026-12-04T09:00:00Z", from: "r2", to: "r1" },
      { stayId: "a", at: "2026-12-02T09:00:00Z", from: "r1", to: "r2" },
    ];
    expect(roomSpans("r1", [stay("a")], moves, day)).toEqual([
      { stayId: "a", from: "2026-12-04", to: "2026-12-05" },
      { stayId: "a", from: "2026-12-01", to: "2026-12-02" },
    ]);
  });
  it("leaves out a room that was changed before the guest came, or on the day he came", () => {
    const s = stay("a", { roomId: "r2" });
    expect(roomSpans("r1", [s], [{ stayId: "a", at: "2026-11-28T09:00:00Z", from: "r1", to: "r2" }], day)).toEqual([]);
    expect(roomSpans("r1", [s], [{ stayId: "a", at: "2026-12-01T12:00:00Z", from: "r1", to: "r2" }], day)).toEqual([]);
  });
  it("keeps a guest who came and left on the same day", () => {
    expect(roomSpans("r1", [stay("a", { checkedOutAt: "2026-12-01T18:00:00Z" })], [], day)).toEqual([{ stayId: "a", from: "2026-12-01", to: "2026-12-01" }]);
  });
});

describe("a date and a count", () => {
  const spans = [{ stayId: "a", from: "2026-12-01", to: "2026-12-05" }, { stayId: "b", from: "2026-12-05", to: "2026-12-07" }];
  it("finds both guests on the day one left and the next came", () => {
    expect(spans.filter((s) => hadRoomOn(s, "2026-12-05")).map((s) => s.stayId)).toEqual(["a", "b"]);
    expect(spans.filter((s) => hadRoomOn(s, "2026-12-08"))).toEqual([]);
  });
  it("counts nights inside a period", () => {
    expect(nightsBetween(spans, "2026-12-03", "2026-12-06")).toBe(3);
    expect(nightsBetween(spans, "2026-12-10", "2026-12-20")).toBe(0);
  });
});

describe("a guest past the planned day of leaving", () => {
  const today = "2026-11-08";
  const span = { stayId: "a", from: "2026-11-01", to: "2026-11-05" };
  it("still has the room, and has slept there since", () => {
    const late = withStillHere([{ ...span, status: "in_house" }], today);
    expect(hadRoomOn(late[0], "2026-11-07")).toBe(true);
    expect(nightsBetween(late, "2026-10-01", today)).toBe(7);
  });
  it("changes nobody who left, moved or is still within the days planned", () => {
    const rows = [{ ...span, status: "checked_out" }, { ...span, status: "moved" }, { ...span, to: today, status: "in_house" }];
    expect(withStillHere(rows, today)).toEqual(rows);
  });
});
