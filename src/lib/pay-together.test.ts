import { describe, expect, it } from "vitest";
import { owedTogether, splitPayment } from "./pay-together";

const rooms = [{ id: "a", balance: 900.5 }, { id: "b", balance: -200 }, { id: "c", balance: 1400 }];

describe("one payment for all rooms", () => {
  it("pays off one room after the other", () => {
    expect(splitPayment(2300.5, rooms)).toEqual([{ stay: "a", amount: 900.5 }, { stay: "c", amount: 1400 }]);
    expect(splitPayment(1000, rooms)).toEqual([{ stay: "a", amount: 900.5 }, { stay: "c", amount: 99.5 }]);
    expect(splitPayment(100, rooms)).toEqual([{ stay: "a", amount: 100 }]);
  });
  it("refuses nothing and too much", () => {
    for (const n of [0, -5, Number.NaN, 2300.51]) expect(splitPayment(n, rooms)).toBeNull();
  });
  it("adds up what is owed, without the room paid ahead", () => {
    expect(owedTogether(rooms)).toBe(2300.5);
  });
});
