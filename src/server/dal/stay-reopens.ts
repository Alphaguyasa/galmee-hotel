import "server-only";
import { hotelErrorKey } from "@/lib/hotel-errors";
import { createClient } from "@/lib/supabase/server";
import type { MutationResult } from "./hotel";
import { getSession } from "./session";

/**
 * Check-outs undone (`ht_stay_reopens`). It is newer than the generated types, and a database without it answers with an
 * error: then the stay page does not offer it.
 */
export type StayReopenDTO = { id: string; at: string; by: string | null; reason: string; balance: number };
type Row = { id: string; created_at: string; created_by_name: string | null; reason: string; balance: number | string };
type Answer<T> = PromiseLike<{ data: T | null; error: { message: string } | null }>;
type Db = {
  rpc(fn: "ht_reopen_stay", args: { p_stay: string; p_reason: string }): Answer<null>;
  from(table: "ht_stay_reopens"): { select(columns: string): { eq(column: string, value: string): { order(column: string, o: { ascending: boolean }): Answer<Row[]> } } };
};
const db = async () => (await createClient()) as unknown as Db;

/** The times this stay was brought back after a check-out, newest first; null when this database cannot do it. */
export async function listStayReopens(stay: string): Promise<StayReopenDTO[] | null> {
  await getSession();
  const { data, error } = await (await db())
    .from("ht_stay_reopens")
    .select("id, created_at, created_by_name, reason, balance")
    .eq("stay_id", stay)
    .order("created_at", { ascending: false });
  if (error) return null;
  return (data ?? []).map((r) => ({ id: r.id, at: r.created_at, by: r.created_by_name, reason: r.reason, balance: Number(r.balance) }));
}

export async function reopenStay(stay: string, reason: string): Promise<MutationResult> {
  const { error } = await (await db()).rpc("ht_reopen_stay", { p_stay: stay, p_reason: reason });
  return error ? { ok: false, error: hotelErrorKey(error.message) } : { ok: true, data: undefined };
}
