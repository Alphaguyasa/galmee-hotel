/** Who slept in a room, and when: from the stays and the room changes made while the guest was in the house. */

export type HistoryStay = { id: string; roomId: string; status: string; checkIn: string; checkOut: string; checkedInAt: string | null; checkedOutAt: string | null };
export type RoomMove = { stayId: string; at: string; from: string; to: string };
/** `from` is the first night, `to` the day the room was left (or will be). */
export type RoomSpan = { stayId: string; from: string; to: string };

const DAY = 86_400_000;
const later = (a: string, b: string) => (a > b ? a : b);

/**
 * The days each stay had in `room`, newest first. A guest who changed rooms has only his own nights in each; a change made
 * before he arrived does not count. `day` turns a moment into the hotel's date.
 */
export function roomSpans(room: string, stays: readonly HistoryStay[], moves: readonly RoomMove[], day: (at: string) => string): RoomSpan[] {
  const byStay = new Map<string, RoomMove[]>();
  for (const m of moves) byStay.set(m.stayId, [...(byStay.get(m.stayId) ?? []), m]);
  const spans: RoomSpan[] = [];
  for (const s of stays) {
    let start = s.checkIn;
    const own: RoomSpan[] = [];
    const inHouse = (byStay.get(s.id) ?? []).filter((m) => m.from !== m.to && s.checkedInAt !== null && m.at >= s.checkedInAt).sort((a, b) => (a.at < b.at ? -1 : 1));
    for (const m of inHouse) {
      const left = later(day(m.at), start);
      // Moved on the day he came: no night was slept in the first room.
      if (m.from === room && left > start) own.push({ stayId: s.id, from: start, to: left });
      start = left;
    }
    if (s.roomId === room) own.push({ stayId: s.id, from: start, to: later(s.status === "checked_out" && s.checkedOutAt ? day(s.checkedOutAt) : s.checkOut, start) });
    spans.push(...own);
  }
  return spans.sort((a, b) => (a.from === b.from ? (a.to < b.to ? 1 : -1) : a.from < b.from ? 1 : -1));
}

/** A guest in the house past the planned day still has the room: for "who was here" and the nights slept, up to `today` and tonight. */
export const withStillHere = <G extends RoomSpan & { status: string }>(spans: readonly G[], today: string): G[] =>
  spans.map((g) => (g.status === "in_house" && g.to < today ? { ...g, to: new Date(Date.parse(today) + DAY).toISOString().slice(0, 10) } : g));

/** Whether the guest had the room on that date: any time from the day he came to the day he left, both counted. */
export const hadRoomOn = (span: RoomSpan, date: string) => span.from <= date && date <= span.to;

/** Nights the room was slept in from `from` up to and without `to`. */
export function nightsBetween(spans: readonly RoomSpan[], from: string, to: string): number {
  return spans.reduce((n, s) => {
    const a = later(s.from, from);
    const b = s.to < to ? s.to : to;
    return b > a ? n + Math.round((Date.parse(b) - Date.parse(a)) / DAY) : n;
  }, 0);
}
