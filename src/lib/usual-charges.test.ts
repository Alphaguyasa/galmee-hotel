import { describe, expect, it } from "vitest";
import { usualCharges, type PastCharge } from "./usual-charges";

let n = 0;
const c = (kind: string, description: string | null, amount: number, more: Partial<PastCharge> = {}): PastCharge => ({ id: `c${++n}`, kind, description, amount, reversesId: null, ...more });

describe("extras charged again and again", () => {
  it("offers repeated ones, most used first, at the newest price", () => {
    const past = [c("drink", "Water 1L", 40), c("laundry", "Shirt", 60), c("drink", "water  1l", 35), c("laundry", "shirt", 50), c("drink", "Water 1L", 35), c("food", "Lunch", 300)];
    expect(usualCharges(past)).toEqual([{ kind: "drink", description: "Water 1L", amount: 40 }, { kind: "laundry", description: "Shirt", amount: 60 }]);
    expect(usualCharges(past, 1)).toHaveLength(1);
  });
  it("leaves out charges without words and charges taken back", () => {
    expect(usualCharges([c("food", null, 100), c("food", " ", 100)])).toEqual([]);
    const wrong = c("food", "Kitfo", 5000);
    expect(usualCharges([c("food", "Kitfo", -5000, { reversesId: wrong.id }), wrong, c("food", "Kitfo", 500), c("food", "Kitfo", 450)])).toEqual([{ kind: "food", description: "Kitfo", amount: 500 }]);
  });
});
