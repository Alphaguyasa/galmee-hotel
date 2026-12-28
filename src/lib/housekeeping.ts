/**
 * Today's housekeeping sheet: one task per room that needs the cleaners, most urgent first. No guest names (the sheet
 * goes to the cleaners). Rooms out of service and clean empty rooms with nothing happening are left out.
 */
export type HkRoom = { id: string; number: string; typeName: string; inService: boolean; dirty: boolean };
export type HkStay = { roomId: string; checkIn: string; checkOut: string; status: string };
export type HkTask = "readyForArrival" | "afterDeparture" | "clean" | "stayover";
export type HkRow = { roomId: string; number: string; typeName: string; task: HkTask; dirty: boolean; departed: boolean };

const ORDER: Record<HkTask, number> = { readyForArrival: 0, afterDeparture: 1, clean: 2, stayover: 3 };

/** Rooms with something to repair, those out of service too: the sheet goes round the house every day. */
export function roomsToFix<R extends { number: string; toFix: string | null }>(rooms: readonly R[]): { number: string; toFix: string }[] {
  return rooms.flatMap((r) => (r.toFix ? [{ number: r.number, toFix: r.toFix }] : [])).sort((a, b) => a.number.localeCompare(b.number, "en", { numeric: true }));
}

export function housekeepingSheet(rooms: HkRoom[], stays: HkStay[], today: string): HkRow[] {
  const live = stays.filter((s) => s.status === "reserved" || s.status === "in_house" || s.status === "checked_out");
  const rows: HkRow[] = [];
  for (const r of rooms) {
    if (!r.inService) continue;
    const mine = live.filter((s) => s.roomId === r.id);
    const leaving = mine.find((s) => (s.status === "in_house" && s.checkOut <= today) || (s.status === "checked_out" && s.checkOut === today));
    const arriving = mine.some((s) => s.checkIn === today && s.status === "reserved");
    const staying = mine.some((s) => s.status === "in_house" && s.checkIn < today && s.checkOut > today);
    let task: HkTask | null = null;
    if (arriving && (r.dirty || leaving)) task = "readyForArrival";
    else if (leaving) task = "afterDeparture";
    else if (r.dirty) task = "clean";
    else if (staying) task = "stayover";
    if (!task) continue;
    rows.push({ roomId: r.id, number: r.number, typeName: r.typeName, task, dirty: r.dirty, departed: leaving?.status === "checked_out" });
  }
  return rows.sort((a, b) => ORDER[a.task] - ORDER[b.task] || a.number.localeCompare(b.number, "en", { numeric: true }));
}
