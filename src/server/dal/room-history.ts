import "server-only";
import { readByIds, readPages } from "@/lib/read-pages";
import { roomSpans, type RoomSpan } from "@/lib/room-history";
import { addisToday } from "@/lib/room-board";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "./session";

export type RoomDTO = { id: string; number: string; typeName: string; inService: boolean; dirty: boolean; toFix: string | null };
export type RoomGuestDTO = RoomSpan & { guest: string; status: string };

const COLUMNS = "id, room_id, status, check_in, check_out, checked_in_at, checked_out_at, customers(name)";

/** A room with everybody who had it, has it or is coming, newest first. Null when it is not a room of this hotel. */
export async function getRoomHistory(id: string): Promise<{ room: RoomDTO; guests: RoomGuestDTO[] } | null> {
  await getSession();
  const supabase = await createClient();
  const [room, now, left] = await Promise.all([
    supabase.from("ht_rooms").select("id, number, in_service, housekeeping, notes, ht_room_types(name)").eq("id", id).maybeSingle(),
    readPages((a, b) => supabase.from("ht_stays").select(COLUMNS).eq("room_id", id).in("status", ["reserved", "in_house", "checked_out"]).order("id").range(a, b), 20_000),
    readPages((a, b) => supabase.from("ht_stay_changes").select("stay_id, new_room_id").eq("old_room_id", id).neq("new_room_id", id).order("id").range(a, b), 20_000),
  ]);
  if (room.error) throw new Error("room_unavailable");
  if (!room.data) return null;
  const here = new Set(now.rows.map((s) => s.id));
  // Guests who were moved out of this room are on another one now.
  const elsewhere = [...new Set(left.rows.map((c) => c.stay_id))].filter((s) => !here.has(s));
  const [moved, changes] = await Promise.all([
    readByIds(elsewhere, (some, a, b) => supabase.from("ht_stays").select(COLUMNS).in("id", some).in("status", ["in_house", "checked_out"]).order("id").range(a, b)),
    readByIds([...here, ...elsewhere], (some, a, b) => supabase.from("ht_stay_changes").select("stay_id, changed_at, old_room_id, new_room_id").in("stay_id", some).order("id").range(a, b)),
  ]);
  const stays = [...now.rows, ...moved];
  const byId = new Map(stays.map((s) => [s.id, s]));
  const spans = roomSpans(
    id,
    stays.map((s) => ({ id: s.id, roomId: s.room_id, status: s.status, checkIn: s.check_in, checkOut: s.check_out, checkedInAt: s.checked_in_at, checkedOutAt: s.checked_out_at })),
    changes.map((c) => ({ stayId: c.stay_id, at: c.changed_at, from: c.old_room_id, to: c.new_room_id })),
    (at) => addisToday(new Date(at)),
  );
  return {
    room: { id: room.data.id, number: room.data.number, typeName: room.data.ht_room_types?.name ?? "", inService: room.data.in_service, dirty: room.data.housekeeping === "dirty", toFix: room.data.notes?.trim() || null },
    guests: spans.map((s) => {
      const stay = byId.get(s.stayId);
      // In another room by now: for this room the guest has left.
      return { ...s, guest: stay?.customers?.name ?? "", status: stay?.room_id === id ? (stay?.status ?? "") : "moved" };
    }),
  };
}
