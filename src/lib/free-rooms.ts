/** Which rooms are free from one day to another and what they would cost: the question on the phone, answered. */
import { stayRate, type RoomTypeRatesDTO } from "@/lib/rate-plans";

export type RoomForOffer = { id: string; number: string; typeId: string; inService: boolean };
export type TypeForOffer = { id: string; name: string; capacity: number };
type Taken = { roomId: string; checkIn: string; checkOut: string; status: string };

export type Offer = {
  typeId: string;
  typeName: string;
  capacity: number;
  /** Rooms free for all nights, by number. */
  free: { id: string; number: string }[];
  inService: number;
  nightly: number | null;
  /** Name of the season rate that applies, if one does. */
  season: string | null;
  total: number | null;
  /** The longest stay from the first day in one room of this kind, when none is free for all nights. */
  nightsPossible: number;
};

const dayMs = 86_400_000;
const nightsBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / dayMs);

/** One offer per room type that has rooms in use, with free rooms first, then by price. */
export function offers(types: readonly TypeForOffer[], rooms: readonly RoomForOffer[], stays: readonly Taken[], groups: RoomTypeRatesDTO[], checkIn: string, checkOut: string): Offer[] {
  const nights = nightsBetween(checkIn, checkOut);
  const holds = stays.filter((s) => s.status !== "checked_out" && s.checkIn < checkOut && s.checkOut > checkIn);
  return types
    .flatMap((type): Offer[] => {
      const own = rooms.filter((r) => r.typeId === type.id && r.inService);
      if (own.length === 0) return [];
      const free: Offer["free"] = [];
      let possible = 0;
      for (const r of own) {
        const first = holds.filter((s) => s.roomId === r.id).map((s) => s.checkIn).sort()[0];
        if (first === undefined) free.push({ id: r.id, number: r.number });
        else possible = Math.max(possible, first <= checkIn ? 0 : nightsBetween(checkIn, first));
      }
      const rate = stayRate({ groups, typeId: type.id, checkIn, chosenPlanId: "", override: "" });
      const nightly = rate.kind === "none" ? null : rate.rate;
      return [
        {
          typeId: type.id,
          typeName: type.name,
          capacity: type.capacity,
          free: free.sort((a, b) => a.number.localeCompare(b.number, "en", { numeric: true })),
          inService: own.length,
          nightly,
          season: rate.kind === "season" ? rate.planName : null,
          total: nightly === null ? null : Math.round(nightly * 100) * nights / 100,
          nightsPossible: free.length > 0 ? nights : possible,
        },
      ];
    })
    .sort((a, b) => Number(b.free.length > 0) - Number(a.free.length > 0) || (a.nightly ?? Infinity) - (b.nightly ?? Infinity) || a.typeName.localeCompare(b.typeName));
}

/** The days asked for: not in the past, at least one night, at most 60; anything else becomes tonight. */
export function askedDays(from: string | undefined, to: string | undefined, today: string, addDays: (day: string, n: number) => string): { checkIn: string; checkOut: string } {
  const good = (d: string | undefined): d is string => d !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));
  const checkIn = good(from) && from >= today ? from : today;
  const checkOut = good(to) && to > checkIn ? to : addDays(checkIn, 1);
  return { checkIn, checkOut: nightsBetween(checkIn, checkOut) > 60 ? addDays(checkIn, 60) : checkOut };
}
