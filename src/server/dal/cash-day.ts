import "server-only";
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
  const { data: people } = await supabase.from("profiles").select("user_id, full_name");
  return {
    // Money without a stay behind it is a guest paying back an old balance.
    cash: cashDay(rows.map((p) => ({ userId: p.user_id, amount: Number(p.amount), method: p.method, current: p.ref_table !== null }))),
    names: new Map((people ?? []).map((p) => [p.user_id, p.full_name])),
    mine: mineOnly ? profile.fullName : null,
  };
}
