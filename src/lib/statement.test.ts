import { describe, expect, it } from "vitest";
import { statementLines } from "./statement";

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
