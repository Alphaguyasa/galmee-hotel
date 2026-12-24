import { offers, type RoomForOffer, type TypeForOffer } from "@/lib/free-rooms";

export type Waiting = {
  id: string;
  guestName: string;
  guestPhone: string | null;
  /** Null: any kind of room will do. */
  typeId: string | null;
  checkIn: string;
  checkOut: string;
  adults: number;
  note: string | null;
  askedAt: string;
};
type Taken = { roomId: string; checkIn: string; checkOut: string; status: string };
export type WaitingMatch = Waiting & { typeName: string | null; free: { id: string; number: string }[] };

/**
 * Who waits, whoever asked first on top, and the rooms free for all their nights now. Days that have begun are cut to what
 * is left of them; when nothing is left the line is out of date and no longer shown. For "any kind" the kinds that sleep
 * enough people come first; with a wish it is that kind only.
 */
export function waitingMatches(waiting: readonly Waiting[], types: readonly TypeForOffer[], rooms: readonly RoomForOffer[], stays: readonly Taken[], today: string): WaitingMatch[] {
  const names = new Map(types.map((t) => [t.id, t.name]));
  return waiting
    .filter((w) => w.checkOut > today)
    .sort((a, b) => a.askedAt.localeCompare(b.askedAt))
    .map((w) => {
      const checkIn = w.checkIn > today ? w.checkIn : today;
      const fits = offers(types, rooms, stays, [], checkIn, w.checkOut)
        .filter((o) => o.free.length > 0 && (w.typeId === null || o.typeId === w.typeId))
        .sort((a, b) => Number(b.capacity >= w.adults) - Number(a.capacity >= w.adults) || a.capacity - b.capacity);
      return { ...w, checkIn, typeName: w.typeId ? (names.get(w.typeId) ?? null) : null, free: fits.flatMap((o) => o.free) };
    });
}
