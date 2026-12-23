import { describe, expect, it } from "vitest";
import { addisToday } from "./room-board";
import { statementLines, statementPeriod } from "./statement";

describe("statementLines", () => {
  it("keeps a running balance and ignores unknown row types", () => {
    const r = statementLines([
      { type: "debt", amount: "1850.00", created_at: "a", ref_table: "ht_stays", ref_id: "s1" },
      { type: "repayment", amount: 1000, created_at: "b", ref_table: null, ref_id: null },
      { type: "adjustment", amount: 999, created_at: "c" },
      { type: "debt", amount: 40.1, created_at: "d", ref_table: "sales", ref_id: "x" },
    ]);
    expect(r.balance).toBe(890.1);
    expect(r.lines.map((l) => l.balanceAfter)).toEqual([1850, 850, 890.1]);
    expect(r.lines.map((l) => l.stayId)).toEqual(["s1", null, null]);
  });

  it("skips rows whose amount is not a number", () => {
    expect(statementLines([{ type: "debt", amount: "abc", created_at: "a" }])).toEqual({ lines: [], balance: 0 });
  });

  it("is zero with no rows", () => expect(statementLines([])).toEqual({ lines: [], balance: 0 }));
});

describe("a check-out that was undone", () => {
  const { lines, balance } = statementLines([
    { id: "a", type: "debt", amount: 1500, created_at: "2026-12-23T06:00:00Z", ref_table: "ht_stays", ref_id: "s1" },
    { id: "b", type: "repayment", amount: 1500, created_at: "2026-12-23T07:00:00Z", ref_table: "ht_stay_reopens", ref_id: "r1" },
    { id: "c", type: "debt", amount: 400, created_at: "2026-12-23T09:00:00Z", ref_table: "ht_stays", ref_id: "s1" },
  ]);
  it("marks the line that takes the bill off, and keeps the balance", () => {
    expect(balance).toBe(400);
    expect(lines.map((l) => [l.id, l.reopened])).toEqual([["a", false], ["b", true], ["c", false]]);
  });
  it("counts it neither as owed nor as paid", () => {
    expect(statementPeriod(lines, "", "", (at) => at.slice(0, 10))).toMatchObject({ opening: 0, charged: 400, paid: 0, closing: 400 });
  });
});

describe("statementPeriod", () => {
  const day = (at: string) => addisToday(new Date(at));
  // 2026-11-30 22:30 UTC is already 1 December in Addis.
  const { lines } = statementLines([
    { type: "debt", amount: 3000, created_at: "2026-11-10T08:00:00Z" },
    { type: "repayment", amount: 1000, created_at: "2026-11-20T08:00:00Z" },
    { type: "debt", amount: 4500, created_at: "2026-11-30T22:30:00Z" },
    { type: "repayment", amount: "2000", created_at: "2026-12-15T08:00:00Z" },
    { type: "debt", amount: 900, created_at: "2027-01-02T08:00:00Z" },
  ]);
  it("starts from what was owed before the period and totals what was charged and paid in it", () => {
    const p = statementPeriod(lines, "2026-12-01", "2026-12-31", day);
    expect(p.opening).toBe(2000);
    expect(p.lines.map((l) => l.amount)).toEqual([4500, 2000]);
    expect(p).toMatchObject({ charged: 4500, paid: 2000, closing: 4500 });
  });
  it("takes everything when no dates are given, and an open end", () => {
    expect(statementPeriod(lines, "", "", day)).toMatchObject({ opening: 0, charged: 8400, paid: 3000, closing: 5400 });
    expect(statementPeriod(lines, "2026-12-01", "", day)).toMatchObject({ opening: 2000, charged: 5400, paid: 2000, closing: 5400 });
  });
});
