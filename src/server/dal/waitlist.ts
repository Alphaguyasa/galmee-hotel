import "server-only";
import { hotelErrorKey } from "@/lib/hotel-errors";
import { daysBetween } from "@/lib/ethiopian-date";
import { waitingMatches, type Waiting, type WaitingMatch } from "@/lib/waitlist";
import { createClient } from "@/lib/supabase/server";
import { listBoardStays, listOfferRooms, type MutationResult } from "./hotel";
import { getSession } from "./session";

/**
 * People waiting for a room (`ht_waitlist`) and the number of people on a stay (`ht_set_people`): both newer than the
 * generated types. A database without them says the table is unknown; then nothing about them is shown.
 */
type Failure = { message: string; code?: string } | null;
type Row = { id: string; guest_name: string; guest_phone: string | null; room_type_id: string | null; check_in: string; check_out: string; adults: number; note: string | null; created_at: string };
type Rows = PromiseLike<{ data: Row[] | null; error: Failure }>;
type Insert = Omit<Row, "id" | "created_at">;
type Db = {
  from(table: "ht_waitlist"): {
    select(columns: string): { is(column: string, value: null): { gt(column: string, value: string): { order(column: string): { limit(n: number): Rows } } }; limit(n: number): Rows };
    insert(row: Insert): PromiseLike<{ error: Failure }>;
  };
  rpc(fn: "ht_waitlist_close", args: { p_id: string; p_as: "booked" | "gone" }): PromiseLike<{ error: Failure }>;
  rpc(fn: "ht_set_people", args: { p_stay: string; p_adults: number; p_children: number }): PromiseLike<{ error: Failure }>;
};
const db = async () => (await createClient()) as unknown as Db;
const unknownTable = (e: Failure) => e?.code === "PGRST205" || e?.code === "42P01";
const COLUMNS = "id, guest_name, guest_phone, room_type_id, check_in, check_out, adults, note, created_at";

export async function hasWaitlist(): Promise<boolean> {
  await getSession();
  const { error } = await (await db()).from("ht_waitlist").select("id").limit(1);
  if (error && !unknownTable(error)) throw new Error("waitlist_failed");
  return !error;
}

/** Open lines with the rooms free for them now, who asked first on top; null when this database has no waiting list. */
export async function listWaiting(today: string): Promise<WaitingMatch[] | null> {
  await getSession();
  const { data, error } = await (await db()).from("ht_waitlist").select(COLUMNS).is("closed_at", null).gt("check_out", today).order("created_at").limit(200);
  if (unknownTable(error)) return null;
  if (error || !data) throw new Error("waitlist_failed");
  if (data.length === 0) return [];
  const waiting: Waiting[] = data.map((r) => ({ id: r.id, guestName: r.guest_name, guestPhone: r.guest_phone, typeId: r.room_type_id, checkIn: r.check_in, checkOut: r.check_out, adults: r.adults, note: r.note, askedAt: r.created_at }));
  const last = waiting.reduce((d, w) => (w.checkOut > d ? w.checkOut : d), today);
  const [{ types, rooms }, stays] = await Promise.all([listOfferRooms(), listBoardStays(today, Math.max(1, daysBetween(last, today)), today)]);
  return waitingMatches(waiting, types, rooms, stays, today);
}

export async function addWaiting(input: { guestName: string; guestPhone?: string; roomType?: string; checkIn: string; checkOut: string; adults: number; note?: string }): Promise<MutationResult> {
  const { error } = await (await db())
    .from("ht_waitlist")
    .insert({ guest_name: input.guestName, guest_phone: input.guestPhone ?? null, room_type_id: input.roomType ?? null, check_in: input.checkIn, check_out: input.checkOut, adults: input.adults, note: input.note ?? null });
  return error ? { ok: false, error: hotelErrorKey(error.message) } : { ok: true, data: undefined };
}

export async function closeWaiting(id: string, as: "booked" | "gone"): Promise<MutationResult> {
  const { error } = await (await db()).rpc("ht_waitlist_close", { p_id: id, p_as: as });
  return error ? { ok: false, error: hotelErrorKey(error.message) } : { ok: true, data: undefined };
}

export async function setPeople(input: { stay: string; adults: number; children: number }): Promise<MutationResult> {
  const { error } = await (await db()).rpc("ht_set_people", { p_stay: input.stay, p_adults: input.adults, p_children: input.children });
  return error ? { ok: false, error: hotelErrorKey(error.message) } : { ok: true, data: undefined };
}
