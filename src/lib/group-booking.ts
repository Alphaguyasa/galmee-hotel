/** Several rooms for one guest in one go: a wedding, a bus, a workshop. Shared by the form and the server. */
export const MAX_GROUP_ROOMS = 30;

export type GroupRoom = { room: string; adults: number };
export type GroupResult = { booked: { room: string; stay: string }[]; refused: { room: string; error: string }[] };

/** Rooms ticked in the form ("room" once per room, "adults-<type>" once per kind), or null when something is off. */
export function pickedRooms(entries: Iterable<[string, unknown]>): GroupRoom[] | null {
  const all = [...entries].filter((e): e is [string, string] => typeof e[1] === "string");
  const adults = new Map(all.filter(([k]) => k.startsWith("adults-")).map(([k, v]) => [k.slice(7), Number(v)]));
  const rooms: GroupRoom[] = [];
  for (const [, value] of all.filter(([k]) => k === "room")) {
    const [room, type = ""] = value.split(":");
    const n = adults.get(type) ?? 1;
    if (!Number.isInteger(n) || n < 1 || n > 20) return null;
    if (!rooms.some((r) => r.room === room)) rooms.push({ room, adults: n });
  }
  return rooms.length > 0 && rooms.length <= MAX_GROUP_ROOMS ? rooms : null;
}

/** What the ticked rooms cost together; null when one of them has no price. */
export function groupTotal(picked: readonly { total: number | null }[]): number | null {
  let cents = 0;
  for (const p of picked) {
    if (p.total === null) return null;
    cents += Math.round(p.total * 100);
  }
  return cents / 100;
}
