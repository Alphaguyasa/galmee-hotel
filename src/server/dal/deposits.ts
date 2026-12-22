import "server-only";
import { hotelErrorKey } from "@/lib/hotel-errors";
import { createClient } from "@/lib/supabase/server";
import type { MutationResult } from "./hotel";

export type DepositStatus = "requested" | "paid" | "expired" | "cancelled";
export type DepositDTO = {
  id: string;
  amount: number;
  code: string;
  status: DepositStatus;
  expiresAt: string;
  txnRef: string | null;
  decidedAt: string | null;
};

/** The latest deposit request of a reservation; null when none was asked for. */
export async function getStayDeposit(stay: string): Promise<DepositDTO | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ht_booking_deposits")
    .select("id, amount, ref_code, status, expires_at, pay_txn_ref, decided_at")
    .eq("stay_id", stay)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error("deposit_unavailable");
  return data
    ? {
        id: data.id,
        amount: Number(data.amount),
        code: data.ref_code,
        status: data.status as DepositStatus,
        expiresAt: data.expires_at,
        txnRef: data.pay_txn_ref,
        decidedAt: data.decided_at,
      }
    : null;
}

export type OpenDepositDTO = { id: string; stayId: string; code: string; amount: number; expiresAt: string; guest: string; phone: string | null; room: string; checkIn: string };

/** Deposits still waited for, the one that runs out first on top: reception matches them with the Telebirr messages. */
export async function listOpenDeposits(): Promise<OpenDepositDTO[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ht_booking_deposits")
    .select("id, stay_id, amount, ref_code, expires_at, ht_stays(check_in, customers(name, phone), ht_rooms(number))")
    .eq("status", "requested")
    .order("expires_at")
    .limit(200);
  if (error) throw new Error("deposit_unavailable");
  return data.map((d) => ({
    id: d.id,
    stayId: d.stay_id,
    code: d.ref_code,
    amount: Number(d.amount),
    expiresAt: d.expires_at,
    guest: d.ht_stays?.customers?.name ?? "",
    phone: d.ht_stays?.customers?.phone ?? null,
    room: d.ht_stays?.ht_rooms?.number ?? "",
    checkIn: d.ht_stays?.check_in ?? "",
  }));
}

export type DepositSettingsDTO = { hasSite: boolean; telebirrNumber: string | null; telebirrName: string | null; amount: number | null; hours: number; kitchenTelegram: string | null };

export async function getDepositSettings(): Promise<DepositSettingsDTO> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ht_sites")
    .select("telebirr_number, telebirr_name, deposit_amount, deposit_hours, kitchen_telegram")
    .maybeSingle();
  if (error) throw new Error("site_unavailable");
  return {
    hasSite: Boolean(data),
    telebirrNumber: data?.telebirr_number ?? null,
    telebirrName: data?.telebirr_name ?? null,
    amount: data?.deposit_amount == null ? null : Number(data.deposit_amount),
    hours: data?.deposit_hours ?? 24,
    kitchenTelegram: data?.kitchen_telegram ?? null,
  };
}

const done = (error: { message: string } | null): MutationResult => (error ? { ok: false, error: hotelErrorKey(error.message) } : { ok: true, data: undefined });

/** These live on the hotel's website row, which exists once the website form was saved (published or not). */
async function saveOnSite(
  tenantId: string,
  values: { telebirr_number?: string | null; telebirr_name?: string | null; deposit_amount?: number | null; deposit_hours?: number; kitchen_telegram?: string | null },
): Promise<MutationResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("ht_sites").update(values).eq("tenant_id", tenantId).select("tenant_id");
  if (error) return done(error);
  return data.length ? done(null) : { ok: false, error: "site_first" };
}

export async function saveDepositSettings(tenantId: string, input: { telebirrNumber?: string; telebirrName?: string; amount?: number; hours: number }): Promise<MutationResult> {
  return saveOnSite(tenantId, {
    telebirr_number: input.telebirrNumber ?? null,
    telebirr_name: input.telebirrName ?? null,
    deposit_amount: input.amount ?? null,
    deposit_hours: input.hours,
  });
}

export async function saveKitchenTelegram(tenantId: string, chat: string | undefined): Promise<MutationResult> {
  return saveOnSite(tenantId, { kitchen_telegram: chat ?? null });
}

/** Asks for a deposit: the guest gets an SMS with the amount, where to send it, the code and until when. */
export async function requestDeposit(stay: string, amount: number | undefined): Promise<MutationResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("ht_request_deposit", { p_stay: stay, p_amount: amount });
  return done(error);
}

/** The money arrived: it becomes a Telebirr payment on the stay, once, and the guest is told the room is held. */
export async function confirmDeposit(deposit: string, txnRef: string): Promise<MutationResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("ht_confirm_deposit", { p_deposit: deposit, p_txn_ref: txnRef });
  return done(error);
}

/** Stops waiting for the deposit; the reservation itself stays. */
export async function cancelDeposit(deposit: string): Promise<MutationResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("ht_cancel_deposit", { p_deposit: deposit });
  return done(error);
}
