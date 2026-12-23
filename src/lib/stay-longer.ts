import { daysBetween } from "@/lib/ethiopian-date";
import { addDays } from "@/lib/room-board";

export type OneMoreNight =
  /** `until` is the new leaving day; `nights` is more than one when the guest already stayed past the day planned. */
  | { possible: true; until: string; nights: number; freeUntil: string | null }
  | { possible: false; takenFrom: string };

/** Can this guest keep the room one night longer? `nextArrival` is the first later booking of the same room, if any. */
export function oneMoreNight(checkOut: string, today: string, nextArrival: string | null): OneMoreNight {
  const from = checkOut > today ? checkOut : today;
  const until = addDays(from, 1);
  if (nextArrival !== null && nextArrival < until) return { possible: false, takenFrom: nextArrival };
  return { possible: true, until, nights: daysBetween(until, checkOut), freeUntil: nextArrival };
}
