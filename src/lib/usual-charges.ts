/** The extras a hotel charges again and again (water, laundry, breakfast): offered as buttons on the stay. */
export type PastCharge = { id: string; kind: string; description: string | null; amount: number; reversesId: string | null };
export type UsualCharge = { kind: string; description: string; amount: number };

/** Charges written at least twice with the same words, most used first, with the newest price. `past` is newest first. */
export function usualCharges(past: readonly PastCharge[], limit = 6): UsualCharge[] {
  const takenBack = new Set(past.map((c) => c.reversesId).filter((id) => id !== null));
  const found = new Map<string, UsualCharge & { count: number }>();
  for (const c of past) {
    const description = c.description?.trim().replace(/\s+/g, " ") ?? "";
    if (!description || c.amount <= 0 || c.reversesId || takenBack.has(c.id)) continue;
    const key = `${c.kind} ${description.toLowerCase()}`;
    const known = found.get(key);
    if (known) known.count += 1;
    else found.set(key, { kind: c.kind, description, amount: c.amount, count: 1 });
  }
  return [...found.values()]
    .filter((c) => c.count > 1)
    .sort((a, b) => b.count - a.count || a.description.localeCompare(b.description))
    .slice(0, limit)
    .map(({ kind, description, amount }) => ({ kind, description, amount }));
}
