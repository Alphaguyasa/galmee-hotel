export type StatementLineDTO = {
  at: string;
  type: "debt" | "repayment";
  amount: number;
  balanceAfter: number;
  /** The stay that left this debt, when the ledger row points at one. */
  stayId: string | null;
};

type LedgerRow = { type: string; amount: number | string; created_at: string; ref_table?: string | null; ref_id?: string | null };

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
      at: r.created_at,
      type: r.type,
      amount,
      balanceAfter: balance,
      stayId: r.ref_table === "ht_stays" && r.ref_id ? r.ref_id : null,
    });
  }
  return { lines, balance };
}
