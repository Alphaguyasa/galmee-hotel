import "server-only";
import { type LostFoundErrorCode, lostFoundError } from "@/lib/lost-found";
import { addDays } from "@/lib/room-board";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "./session";

export type LostItemDTO = {
  id: string;
  foundOn: string;
  place: string | null;
  description: string;
  status: "held" | "returned" | "disposed";
  closedAt: string | null;
  closeNote: string | null;
  notifiedAt: string | null;
  stay: { id: string; guest: string; room: string | null; hasContact: boolean } | null;
};

export type StayChoiceDTO = { id: string; label: string };

/**
 * Items held now, then those closed in the last 30 days. `enabled` is false while the lost-and-found table is not
 * in the database, so the page can say so instead of failing.
 */
export async function listLostItems(today: string): Promise<{ enabled: boolean; items: LostItemDTO[] }> {
  await getSession();
  const supabase = await createClient();
  const since = `${addDays(today, -30)}T00:00:00+03:00`;
  const { data, error } = await supabase
    .from("ht_lost_found")
    .select("id, found_on, place, description, status, closed_at, close_note, notified_at, stay_id")
    .or(`status.eq.held,closed_at.gte.${since}`)
    .order("found_on", { ascending: false })
    .limit(300);
  if (error) return { enabled: false, items: [] };
  const stayIds = [...new Set(data.map((r) => r.stay_id).filter((x): x is string => Boolean(x)))];
  const stays = stayIds.length
    ? await supabase.from("ht_stays").select("id, room_id, customers(name, phone, telegram_chat_id), ht_rooms(number)").in("id", stayIds)
    : { data: [], error: null };
  const byId = new Map(
    // read-ok: the thing found is listed with or without its guest.
    (stays.data ?? []).map((s) => {
      const c = s.customers as { name: string; phone: string | null; telegram_chat_id: string | null } | null;
      const room = s.ht_rooms as { number: string } | null;
      return [
        s.id,
        {
          id: s.id,
          guest: c?.name ?? "",
          room: room?.number ?? null,
          hasContact: Boolean(c?.telegram_chat_id?.trim()) || /^\+?\d{9,15}$/.test((c?.phone ?? "").replace(/[\s-]/g, "")),
        },
      ];
    }),
  );
  const items = data.map((r) => ({
    id: r.id,
    foundOn: r.found_on,
    place: r.place,
    description: r.description,
    status: r.status as LostItemDTO["status"],
    closedAt: r.closed_at,
    closeNote: r.close_note,
    notifiedAt: r.notified_at,
    stay: r.stay_id ? byId.get(r.stay_id) ?? null : null,
  }));
  // Held first (newest found first), then closed (newest closed first).
  items.sort((a, b) => Number(b.status === "held") - Number(a.status === "held") || (b.closedAt ?? b.foundOn).localeCompare(a.closedAt ?? a.foundOn));
  return { enabled: true, items };
}

/** Stays of the last two weeks and today's guests, to say whose the item probably is. */
export async function recentStayChoices(today: string): Promise<StayChoiceDTO[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ht_stays")
    .select("id, check_out, customers(name), ht_rooms(number)")
    .in("status", ["in_house", "checked_out"])
    .gte("check_out", addDays(today, -14))
    .lte("check_in", today)
    .order("check_out", { ascending: false })
    .limit(200);
  if (error) return [];
  return data.map((s) => {
    const c = s.customers as { name: string } | null;
    const room = s.ht_rooms as { number: string } | null;
    return { id: s.id, label: `${room?.number ?? "?"} · ${c?.name ?? ""}` };
  });
}

export type LostFoundResult = { ok: true; channel?: string } | { ok: false; code: LostFoundErrorCode };

const done = (error: { message: string; code?: string } | null, channel?: string): LostFoundResult =>
  error ? { ok: false, code: lostFoundError(error.message, error.code) } : { ok: true, channel };

export async function addLostItem(input: { stayId: string | null; place: string; description: string }): Promise<LostFoundResult> {
  await getSession();
  const supabase = await createClient();
  // Both may be null in the database; the generated types leave that out.
  const { error } = await supabase.rpc("ht_lost_found_add", { p_stay: input.stayId as string, p_place: (input.place || null) as string, p_description: input.description });
  return done(error);
}

export async function notifyLostItem(id: string, body: string): Promise<LostFoundResult> {
  await getSession();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("ht_lost_found_notify", { p_id: id, p_body: body });
  return done(error, typeof data === "string" ? data : undefined);
}

export async function closeLostItem(id: string, outcome: "returned" | "disposed", note: string): Promise<LostFoundResult> {
  await getSession();
  const supabase = await createClient();
  const { error } = await supabase.rpc("ht_lost_found_close", { p_id: id, p_outcome: outcome, p_note: (note || null) as string });
  return done(error);
}

/** The stored item's description, for composing the message on the server. */
export async function lostItemDescription(id: string): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("ht_lost_found").select("description").eq("id", id).maybeSingle();
  if (error) throw new Error("lost_item_failed");
  return data?.description ?? null;
}
