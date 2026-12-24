/** The rooms one guest has at the same time: who can come in now, and who can leave, in one go. */
export type TogetherRoom = { id: string; roomNumber: string; checkIn: string; checkOut: string; status: string; balance: number };

const byNumber = (a: TogetherRoom, b: TogetherRoom) => a.roomNumber.localeCompare(b.roomNumber, "en", { numeric: true });

/** Booked rooms whose first night has come. Rooms of a later day wait for their own day. */
export function roomsArriving(rooms: readonly TogetherRoom[], today: string): TogetherRoom[] {
  return rooms.filter((r) => r.status === "reserved" && r.checkIn <= today).sort(byNumber);
}

export type Leaving = {
  /** Paid to the cent: these can close together. */
  ready: TogetherRoom[];
  /** Money is still owed, or has to be given back: each is closed on its own page, where that is settled. */
  unsettled: TogetherRoom[];
};

export function roomsLeaving(rooms: readonly TogetherRoom[]): Leaving {
  const inside = rooms.filter((r) => r.status === "in_house").sort(byNumber);
  const settled = (r: TogetherRoom) => Math.round(r.balance * 100) === 0;
  return { ready: inside.filter(settled), unsettled: inside.filter((r) => !settled(r)) };
}

/** Ticked before anything is touched: those whose last day has come; when it has for none, the desk ticks them itself. */
export const dueToLeave = (rooms: readonly TogetherRoom[], today: string): string[] => rooms.filter((r) => r.checkOut <= today).map((r) => r.id);
