import { describe, expect, it } from "vitest";
import { stayPayments, type StayPaymentRow } from "./stay-payments";

const row = (id: string, amount: number, over: Partial<StayPaymentRow> = {}): StayPaymentRow => ({ id, amount, createdAt: `2026-12-22T0${id}:00:00Z`, method: "cash", reference: null, reversesId: null, reason: null, ...over });

describe("stayPayments", () => {
  it("shows a payment taken back once, with why and when", () => {
    expect(stayPayments([row("1", 600), row("2", 100), row("3", -600, { reversesId: "1", reason: "Wrong room" })])).toEqual([
      { id: "1", amount: 600, createdAt: "2026-12-22T01:00:00Z", method: "cash", reference: null, undone: { reason: "Wrong room", at: "2026-12-22T03:00:00Z" } },
      { id: "2", amount: 100, createdAt: "2026-12-22T02:00:00Z", method: "cash", reference: null, undone: null },
    ]);
  });
});
