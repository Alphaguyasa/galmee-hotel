/** The payments of a stay as the desk sees them: each once, with whether it was taken back. */
export type StayPaymentRow = { id: string; amount: number; createdAt: string; method: string | null; reference: string | null; reversesId: string | null; reason: string | null };
export type StayPayment = { id: string; amount: number; createdAt: string; method: string | null; reference: string | null; undone: { reason: string; at: string } | null };

/** A payment taken back has a second line below zero (`reversesId`); here the two become one marked line. */
export function stayPayments(rows: readonly StayPaymentRow[]): StayPayment[] {
  const undone = new Map(rows.flatMap((r) => (r.reversesId ? [[r.reversesId, { reason: r.reason ?? "", at: r.createdAt }] as const] : [])));
  return rows.filter((r) => !r.reversesId).map(({ id, amount, createdAt, method, reference }) => ({ id, amount, createdAt, method, reference, undone: undone.get(id) ?? null }));
}

export const UNDO_REASONS = ["wrongRoom", "wrongAmount", "twice", "other"] as const;
export const REOPEN_REASONS = ["wrongRoom", "staysOn", "other"] as const;
