export type StatementLineDTO = {
  /** The line in the credit book. */
  id: string;
  at: string;
  type: "debt" | "repayment";
  amount: number;
  balanceAfter: number;
  /** The stay that left this debt, when the ledger row points at one. */
  stayId: string | null;
  /** Not money: the bill of a check-out that was undone, taken off again. */
  reopened: boolean;
};

type LedgerRow = { id?: string; type: string; amount: number | string; created_at: string; ref_table?: string | null; ref_id?: string | null };

/** Turns credit ledger rows (oldest first) into statement lines with the running balance. */
export function statementLines(rows: LedgerRow[]): { lines: StatementLineDTO[]; balance: number } {
  let balance = 0;
  const lines: StatementLineDTO[] = [];
  for (const r of rows) {
    if (r.type !== "debt" && r.type !== "repayment") continue;
    const amount = Number(r.amount);
    if (!Number.isFinite(amount)) continue;
    balance = Math.round((balance + (r.type === "debt" ? amount : -amount)) * 100) / 100;
    lines.push({
      id: r.id ?? String(lines.length),
      at: r.created_at,
      type: r.type,
      amount,
      balanceAfter: balance,
      stayId: r.ref_table === "ht_stays" && r.ref_id ? r.ref_id : null,
      reopened: r.ref_table === "ht_stay_reopens",
    });
  }
  return { lines, balance };
}

export type StatementPeriod = {
  /** What was owed before the first night of the period (0 when the period starts at the beginning). */
  opening: number;
  lines: StatementLineDTO[];
  charged: number;
  paid: number;
  closing: number;
};

/**
 * Cuts the statement to the days `from`..`to` (Addis dates, both counted; either may be empty for
 * "from the start" / "up to today") for the printed A4 statement a company gets at month end.
 */
export function statementPeriod(lines: StatementLineDTO[], from: string, to: string, day: (at: string) => string): StatementPeriod {
  let opening = 0;
  const inRange: StatementLineDTO[] = [];
  for (const l of lines) {
    const d = day(l.at);
    if (from && d < from) {
      opening = l.balanceAfter;
      continue;
    }
    if (to && d > to) break;
    inRange.push(l);
  }
  const sum = (type: StatementLineDTO["type"]) =>
    Math.round(inRange.filter((l) => l.type === type).reduce((s, l) => s + l.amount, 0) * 100) / 100;
  // A bill taken off again was never owed, and nobody paid it.
  const undone = Math.round(inRange.filter((l) => l.reopened).reduce((s, l) => s + l.amount, 0) * 100) / 100;
  const charged = Math.round((sum("debt") - undone) * 100) / 100;
  const paid = Math.round((sum("repayment") - undone) * 100) / 100;
  return { opening, lines: inRange, charged, paid, closing: Math.round((opening + charged - paid) * 100) / 100 };
}
