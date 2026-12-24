import { daysBetween } from "@/lib/ethiopian-date";
import type { RoomBill } from "@/lib/group-bill";

export type RoomLine = { roomTypeName: string; nights: number; rooms: number; perRoom: number };

/**
 * What an office is asked to pay for rooms that are booked already: rooms of one kind, for the same nights and at the same
 * price, are one line. The nights are the ones booked, not those slept so far. A room given for nothing is left out.
 */
export function roomLines(bills: readonly Pick<RoomBill, "roomTypeName" | "checkIn" | "checkOut" | "nightlyRate">[]): RoomLine[] {
  const lines = new Map<string, RoomLine>();
  for (const b of bills) {
    const nights = daysBetween(b.checkOut, b.checkIn);
    const perRoom = (Math.round(b.nightlyRate * 100) * nights) / 100;
    if (!(perRoom > 0)) continue;
    const key = JSON.stringify([b.roomTypeName, nights, perRoom]);
    const line = lines.get(key);
    if (line) line.rooms += 1;
    else lines.set(key, { roomTypeName: b.roomTypeName, nights, rooms: 1, perRoom });
  }
  return [...lines.values()];
}
