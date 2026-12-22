import { addDays } from "@/lib/room-board";

type DeskStay = { status: string; checkIn: string; checkOut: string; room: string };

export type DeskLists<T extends DeskStay> = {
  /** In the room, due out today or already past it (`late`), the longest over first. */
  leaving: (T & { late: number })[];
  /** Reserved for today, or for an earlier day and never came (`late` days). */
  arriving: (T & { late: number })[];
  tomorrow: T[];
};

const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
const byRoom = (a: DeskStay, b: DeskStay) => a.room.localeCompare(b.room, "en", { numeric: true });

/** Who reception should see at the desk today, and who comes tomorrow. */
export function deskLists<T extends DeskStay>(stays: readonly T[], today: string): DeskLists<T> {
  const withLate = (list: T[], day: (s: T) => string) =>
    list.map((s) => ({ ...s, late: Math.max(0, daysBetween(day(s), today)) })).sort((a, b) => b.late - a.late || byRoom(a, b));
  return {
    leaving: withLate(stays.filter((s) => s.status === "in_house" && s.checkOut <= today), (s) => s.checkOut),
    arriving: withLate(stays.filter((s) => s.status === "reserved" && s.checkIn <= today), (s) => s.checkIn),
    tomorrow: stays.filter((s) => s.status === "reserved" && s.checkIn === addDays(today, 1)).sort(byRoom),
  };
}
