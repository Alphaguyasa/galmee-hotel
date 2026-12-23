/** One amount for all rooms of a guest: which part goes to which room. The first room is paid off first, then the next. */
export type RoomOwing = { id: string; balance: number };
export type RoomPart = { stay: string; amount: number };

/** Null when the amount is nothing, or more than the rooms owe together. */
export function splitPayment(amount: number, rooms: readonly RoomOwing[]): RoomPart[] | null {
  let left = Math.round(amount * 100);
  if (!(left > 0)) return null;
  const parts: RoomPart[] = [];
  for (const r of rooms) {
    const take = Math.min(left, Math.round(r.balance * 100));
    if (take <= 0) continue;
    parts.push({ stay: r.id, amount: take / 100 });
    left -= take;
  }
  return left > 0 ? null : parts;
}

/** What the rooms owe together. A room paid ahead does not lower it: its money belongs to its own bill. */
export function owedTogether(rooms: readonly RoomOwing[]): number {
  return rooms.reduce((n, r) => n + Math.max(0, Math.round(r.balance * 100)), 0) / 100;
}
