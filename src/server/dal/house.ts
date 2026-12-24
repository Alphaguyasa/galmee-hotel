import "server-only";
import { hotelErrorKey } from "@/lib/hotel-errors";
import type { House } from "@/lib/house";
import { createClient } from "@/lib/supabase/server";
import type { MutationResult } from "./hotel";
import { getSession } from "./session";

/** What guests ask at the desk, one row per hotel (`ht_house`); all empty until it is filled in. */
export async function getHouse(): Promise<House> {
  await getSession();
  const { data, error } = await (await createClient()).from("ht_house").select("wifi_name, wifi_password, breakfast, leave_by, notes").maybeSingle();
  if (error) throw new Error("house_failed");
  return { wifiName: data?.wifi_name ?? null, wifiPassword: data?.wifi_password ?? null, breakfast: data?.breakfast ?? null, leaveBy: data?.leave_by ?? null, notes: data?.notes ?? null };
}

export async function saveHouse(h: House): Promise<MutationResult> {
  const { tenant } = await getSession();
  const { error } = await (await createClient())
    .from("ht_house")
    .upsert({ tenant_id: tenant.id, wifi_name: h.wifiName, wifi_password: h.wifiPassword, breakfast: h.breakfast, leave_by: h.leaveBy, notes: h.notes, updated_at: new Date().toISOString() });
  return error ? { ok: false, error: hotelErrorKey(error.message) } : { ok: true, data: undefined };
}
