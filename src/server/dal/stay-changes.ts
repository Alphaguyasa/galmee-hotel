import "server-only";
import { hotelErrorKey } from "@/lib/hotel-errors";
import { createClient } from "@/lib/supabase/server";
import type { MutationResult } from "./hotel";

export type StayChangeDTO = {
  id: string;
  at: string;
  by: string | null;
  /** Only what changed; the rest is null. */
  checkIn: { from: string; to: string } | null;
  checkOut: { from: string; to: string } | null;
  room: { from: string; to: string } | null;
  rate: { from: number; to: number } | null;
};

/**
 * What was changed on a stay after it was made, newest first. `enabled` is false while the database part is not in
 * place, so the stay page leaves the change form out instead of failing.
 */
export async function listStayChanges(stay: string, rooms: { id: string; number: string }[]): Promise<{ enabled: boolean; rows: StayChangeDTO[] }> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ht_stay_changes")
    .select("id, changed_at, changed_by, old_check_in, new_check_in, old_check_out, new_check_out, old_room_id, new_room_id, old_rate, new_rate")
    .eq("stay_id", stay)
    .order("changed_at", { ascending: false })
    .limit(100);
  if (error) return { enabled: false, rows: [] };
  const ids = [...new Set(data.flatMap((c) => (c.changed_by ? [c.changed_by] : [])))];
  const people = ids.length ? await supabase.from("profiles").select("user_id, full_name").in("user_id", ids) : null;
  // read-ok: only the names beside the figures; a line without one stays right.
  const names = new Map((people?.data ?? []).map((p) => [p.user_id, p.full_name]));
  const numbers = new Map(rooms.map((r) => [r.id, r.number]));
  const changed = <T>(from: T, to: T) => (from === to ? null : { from, to });
  return {
    enabled: true,
    rows: data.map((c) => ({
      id: c.id,
      at: c.changed_at,
      by: c.changed_by ? (names.get(c.changed_by) ?? null) : null,
      checkIn: changed(c.old_check_in, c.new_check_in),
      checkOut: changed(c.old_check_out, c.new_check_out),
      room: c.old_room_id === c.new_room_id ? null : { from: numbers.get(c.old_room_id) ?? "?", to: numbers.get(c.new_room_id) ?? "?" },
      rate: changed(Number(c.old_rate), Number(c.new_rate)),
    })),
  };
}

export async function changeStay(input: { stay: string; checkIn?: string; checkOut: string; room: string; nightlyRate?: number }): Promise<MutationResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("ht_change_stay", {
    p_stay: input.stay,
    p_check_in: input.checkIn,
    p_check_out: input.checkOut,
    p_room: input.room,
    p_nightly_rate: input.nightlyRate,
  });
  return error ? { ok: false, error: hotelErrorKey(error.message) } : { ok: true, data: undefined };
}
