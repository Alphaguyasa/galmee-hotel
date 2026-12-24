import "server-only";
import { hotelErrorKey } from "@/lib/hotel-errors";
import { createClient } from "@/lib/supabase/server";
import type { MutationResult } from "./hotel";
import { getSession } from "./session";

/** Check-outs undone (`ht_stay_reopens`). */
export type StayReopenDTO = { id: string; at: string; by: string | null; reason: string; balance: number };

/** The times this stay was brought back after a check-out, newest first. */
export async function listStayReopens(stay: string): Promise<StayReopenDTO[]> {
  await getSession();
  const { data, error } = await (await createClient())
    .from("ht_stay_reopens")
    .select("id, created_at, created_by_name, reason, balance")
    .eq("stay_id", stay)
    .order("created_at", { ascending: false });
  if (error) throw new Error("reopens_failed");
  return data.map((r) => ({ id: r.id, at: r.created_at, by: r.created_by_name, reason: r.reason, balance: Number(r.balance) }));
}

export async function reopenStay(stay: string, reason: string): Promise<MutationResult> {
  const { error } = await (await createClient()).rpc("ht_reopen_stay", { p_stay: stay, p_reason: reason });
  return error ? { ok: false, error: hotelErrorKey(error.message) } : { ok: true, data: undefined };
}
