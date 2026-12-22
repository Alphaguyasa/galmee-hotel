import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cashDay, type CashDay } from "@/lib/galmee/cash-day";
import { readPages } from "@/lib/read-pages";
import { addDays } from "@/lib/room-board";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "./session";

/** Every payment recorded on one day (Addis Ababa). Staff get only what they took in themselves (`mine`: their name). */
export async function getCashDay(day: string): Promise<{ cash: CashDay; names: Map<string, string>; mine: string | null }> {
  const { profile, userId } = await getSession();
  const mineOnly = profile.role !== "owner" && profile.role !== "manager";
  const supabase = await createClient();
  const { rows, capped } = await readPages((from, to) => {
    let query = supabase
      .from("payments")
      .select("id, user_id, amount, method, ref_table")
      .gte("created_at", `${day}T00:00:00+03:00`)
      .lt("created_at", `${addDays(day, 1)}T00:00:00+03:00`);
    if (mineOnly) query = query.eq("user_id", userId);
    return query.order("id").range(from, to);
  }, 20_000);
  // A total with payments missing would be a wrong number shown as a right one.
  if (capped) throw new Error("cash_day_too_many_payments");
  // Payments taken back on this day, by whoever took them back. The columns may not be on this database yet.
  let undoneQuery = (supabase as unknown as SupabaseClient)
    .from("ht_stay_payments")
    .select("amount, created_by, payments(method)")
    .not("reverses_id", "is", null)
    .gte("created_at", `${day}T00:00:00+03:00`)
    .lt("created_at", `${addDays(day, 1)}T00:00:00+03:00`);
  if (mineOnly) undoneQuery = undoneQuery.eq("created_by", userId);
  const undone = await undoneQuery.limit(1000);
  if (undone.error && undone.error.code !== "42703") throw new Error("cash_day_failed");
  const back = ((undone.data ?? []) as unknown as { amount: number | string; created_by: string | null; payments: { method: string } | null }[]).map((r) => ({
    userId: r.created_by, amount: Number(r.amount), method: r.payments?.method ?? "other", current: true,
  }));
  const { data: people } = await supabase.from("profiles").select("user_id, full_name");
  return {
    // Money without a stay behind it is a guest paying back an old balance.
    cash: { ...cashDay([...rows.map((p) => ({ userId: p.user_id, amount: Number(p.amount), method: p.method as string, current: p.ref_table !== null })), ...back]), count: rows.length },
    names: new Map((people ?? []).map((p) => [p.user_id, p.full_name])),
    mine: mineOnly ? profile.fullName : null,
  };
}
