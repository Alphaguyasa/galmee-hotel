import "server-only";
import { hotelErrorKey } from "@/lib/hotel-errors";
import type { House } from "@/lib/house";
import { createClient } from "@/lib/supabase/server";
import type { MutationResult } from "./hotel";
import { getSession } from "./session";

/**
 * `ht_house`, one row per hotel. It is newer than the generated types, and a database without it answers with an error:
 * then no screen offers it.
 */
type Row = { wifi_name: string | null; wifi_password: string | null; breakfast: string | null; leave_by: string | null; notes: string | null };
type Failure = { message: string } | null;
type Db = {
  from(table: "ht_house"): {
    select(columns: string): { maybeSingle(): PromiseLike<{ data: Row | null; error: Failure }> };
    upsert(row: Row & { tenant_id: string; updated_at: string }): PromiseLike<{ error: Failure }>;
  };
};
const db = async () => (await createClient()) as unknown as Db;

/** Null when this database cannot keep it yet. */
export async function getHouse(): Promise<House | null> {
  await getSession();
  const { data, error } = await (await db()).from("ht_house").select("wifi_name, wifi_password, breakfast, leave_by, notes").maybeSingle();
  if (error) return null;
  return { wifiName: data?.wifi_name ?? null, wifiPassword: data?.wifi_password ?? null, breakfast: data?.breakfast ?? null, leaveBy: data?.leave_by ?? null, notes: data?.notes ?? null };
}

export async function saveHouse(h: House): Promise<MutationResult> {
  const { tenant } = await getSession();
  const { error } = await (await db())
    .from("ht_house")
    .upsert({ tenant_id: tenant.id, wifi_name: h.wifiName, wifi_password: h.wifiPassword, breakfast: h.breakfast, leave_by: h.leaveBy, notes: h.notes, updated_at: new Date().toISOString() });
  return error ? { ok: false, error: hotelErrorKey(error.message) } : { ok: true, data: undefined };
}
