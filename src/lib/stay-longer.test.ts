import { describe, expect, it } from "vitest";
import { oneMoreNight } from "./stay-longer";

describe("one more night in the same room", () => {
  it("adds a night after the planned leaving day", () => {
    expect(oneMoreNight("2026-12-25", "2026-12-23", null)).toEqual({ possible: true, until: "2026-12-26", nights: 1, freeUntil: null });
    expect(oneMoreNight("2026-12-23", "2026-12-23", "2026-12-24")).toEqual({ possible: true, until: "2026-12-24", nights: 1, freeUntil: "2026-12-24" });
  });
  it("counts the nights a guest already stayed over", () => {
    expect(oneMoreNight("2026-12-21", "2026-12-23", null)).toMatchObject({ until: "2026-12-24", nights: 3 });
  });
  it("says from when the room is promised to someone else", () => {
    expect(oneMoreNight("2026-12-25", "2026-12-23", "2026-12-25")).toEqual({ possible: false, takenFrom: "2026-12-25" });
    expect(oneMoreNight("2026-12-21", "2026-12-23", "2026-12-22")).toEqual({ possible: false, takenFrom: "2026-12-22" });
  });
});
