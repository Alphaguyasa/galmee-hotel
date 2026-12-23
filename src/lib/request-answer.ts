import type { Offer } from "@/lib/free-rooms";

/** What the hotel can answer to a website request: the kind asked for when it is free, else another kind with room for everyone, else nothing. */
export type RequestAnswer = { kind: "passed" } | { kind: "asked" | "other"; offer: Offer } | { kind: "none" };

export function answerFor(request: { roomTypeName: string | null; adults: number; checkIn: string }, list: readonly Offer[], today: string): RequestAnswer {
  if (request.checkIn < today) return { kind: "passed" };
  const free = list.filter((o) => o.free.length > 0);
  if (request.roomTypeName !== null) {
    const asked = free.find((o) => o.typeName === request.roomTypeName);
    if (asked) return { kind: "asked", offer: asked };
  }
  // `list` is sorted by price: the cheapest kind that sleeps them all.
  const fits = free.find((o) => o.capacity >= request.adults);
  if (!fits) return { kind: "none" };
  return { kind: request.roomTypeName === null ? "asked" : "other", offer: fits };
}
