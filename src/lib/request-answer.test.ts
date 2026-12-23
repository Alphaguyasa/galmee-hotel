import { describe, expect, it } from "vitest";
import type { Offer } from "./free-rooms";
import { answerFor } from "./request-answer";

const offer = (typeName: string, capacity: number, free: number): Offer => ({ typeId: typeName, typeName, capacity, free: Array.from({ length: free }, (_, i) => ({ id: `${i}`, number: `${i}` })), inService: 3, nightly: 500, season: null, total: 500, nightsPossible: 1 });
const ask = (roomTypeName: string | null, adults: number, checkIn = "2026-12-25") => ({ roomTypeName, adults, checkIn });
const today = "2026-12-23";

describe("answering a request from the website", () => {
  const list = [offer("Single", 1, 2), offer("Double", 2, 1), offer("Suite", 4, 0)];
  it("offers the kind asked for, even for more people than it usually sleeps", () => {
    expect(answerFor(ask("Single", 2), list, today)).toMatchObject({ kind: "asked", offer: { typeName: "Single" } });
  });
  it("offers the cheapest other kind that sleeps them all", () => {
    expect(answerFor(ask("Suite", 2), list, today)).toMatchObject({ kind: "other", offer: { typeName: "Double" } });
    expect(answerFor(ask(null, 1), list, today)).toMatchObject({ kind: "asked", offer: { typeName: "Single" } });
  });
  it("says no when nothing fits, and when the day has passed", () => {
    expect(answerFor(ask("Suite", 4), list, today)).toEqual({ kind: "none" });
    expect(answerFor(ask("Single", 1, "2026-12-22"), list, today)).toEqual({ kind: "passed" });
  });
});
