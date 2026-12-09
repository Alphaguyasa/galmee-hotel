import { addisToday } from "./room-board";

/** A stay as the breakfast list needs it. Dates are Addis calendar days (YYYY-MM-DD). */
export type BreakfastStay = {
  room: string;
  guest: string;
  adults: number;
  children: number;
  status: string;
  checkIn: string;
  checkOut: string;
  /** When the guest actually left, if they did. */
  checkedOutAt: string | null;
};

export type BreakfastRow = {
  room: string;
  guest: string;
  adults: number;
  children: number;
  /** The guest is due to leave (or left) this morning: the kitchen may serve them early. */
  leavesToday: boolean;
};

export type BreakfastList = { rows: BreakfastRow[]; rooms: number; adults: number; children: number };

/**
 * Who eats breakfast on `morning`: everyone who slept in the hotel the night before.
 * That is a guest who arrived before that morning and is still in the house, or who
 * checked out on that morning or later. Reservations that never arrived are left out.
 * Rows are in room order (101, 102, ..., 110), not alphabetical.
 */
export function breakfastList(stays: BreakfastStay[], morning: string): BreakfastList {
  const rows: BreakfastRow[] = [];
  for (const s of stays) {
    if (s.checkIn >= morning) continue;
    const stayed =
      s.status === "in_house" ||
      (s.status === "checked_out" && s.checkedOutAt !== null && addisToday(new Date(s.checkedOutAt)) >= morning);
    if (!stayed) continue;
    const leftThatMorning = s.status === "checked_out" && addisToday(new Date(s.checkedOutAt!)) === morning;
    rows.push({
      room: s.room,
      guest: s.guest,
      adults: s.adults,
      children: s.children,
      leavesToday: s.checkOut <= morning || leftThatMorning,
    });
  }
  rows.sort((a, b) => a.room.localeCompare(b.room, "en", { numeric: true }) || a.guest.localeCompare(b.guest));
  return {
    rows,
    rooms: new Set(rows.map((r) => r.room)).size,
    adults: rows.reduce((n, r) => n + r.adults, 0),
    children: rows.reduce((n, r) => n + r.children, 0),
  };
}
