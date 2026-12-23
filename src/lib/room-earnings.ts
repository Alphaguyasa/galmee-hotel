import { daysBetween } from "@/lib/ethiopian-date";

/** What each kind of room and each way of booking brought in: the value of the nights slept, not the money received. */
export type EarningStay = { roomTypeId: string; source: string; checkIn: string; checkOut: string; nightlyRate: number; finalRoomTotal: number | null };
export type EarningLine = { key: string; nights: number; earned: number; perNight: number };
export type TypeEarning = EarningLine & { rooms: number; capacity: number };

const dayAfter = (day: string) => new Date(Date.parse(day) + 86_400_000).toISOString().slice(0, 10);

/** Nights are counted as on the daily report: a night belongs to the day it starts on. `from` and `to` are both included. */
export function roomEarnings(stays: readonly EarningStay[], rooms: readonly { typeId: string; inService: boolean }[], from: string, to: string): { types: TypeEarning[]; sources: EarningLine[]; nights: number; earned: number; capacity: number } {
  const end = dayAfter(to);
  const days = daysBetween(end, from);
  const types = new Map<string, { nights: number; cents: number }>();
  const sources = new Map<string, { nights: number; cents: number }>();
  const add = (map: typeof types, key: string, nights: number, cents: number) => {
    const line = map.get(key) ?? { nights: 0, cents: 0 };
    map.set(key, { nights: line.nights + nights, cents: line.cents + cents });
  };
  let nights = 0;
  let total = 0;
  for (const s of stays) {
    const start = s.checkIn > from ? s.checkIn : from;
    const stop = s.checkOut < end ? s.checkOut : end;
    const slept = daysBetween(stop, start);
    if (slept <= 0) continue;
    // A closed stay keeps the room total it was billed with, also when the rate changed on the way.
    const all = daysBetween(s.checkOut, s.checkIn);
    const cents = Math.round(s.finalRoomTotal !== null && all > 0 ? (s.finalRoomTotal * 100 * slept) / all : s.nightlyRate * 100 * slept);
    add(types, s.roomTypeId, slept, cents);
    add(sources, s.source, slept, cents);
    nights += slept;
    total += cents;
  }
  const line = (key: string, l: { nights: number; cents: number } | undefined): EarningLine => ({ key, nights: l?.nights ?? 0, earned: (l?.cents ?? 0) / 100, perNight: l?.nights ? Math.round(l.cents / l.nights) / 100 : 0 });
  const byEarned = (a: EarningLine, b: EarningLine) => b.earned - a.earned || b.nights - a.nights || a.key.localeCompare(b.key);
  const inUse = new Map<string, number>();
  for (const r of rooms) if (r.inService) inUse.set(r.typeId, (inUse.get(r.typeId) ?? 0) + 1);
  return {
    types: [...new Set([...inUse.keys(), ...types.keys()])]
      .map((id) => ({ ...line(id, types.get(id)), rooms: inUse.get(id) ?? 0, capacity: (inUse.get(id) ?? 0) * days }))
      .sort(byEarned),
    sources: [...sources].map(([key, l]) => line(key, l)).sort(byEarned),
    nights,
    earned: total / 100,
    capacity: [...inUse.values()].reduce((n, c) => n + c, 0) * days,
  };
}
