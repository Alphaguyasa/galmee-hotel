import "server-only";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "./session";

/** Rows read per request (the API returns at most 1000) and the most read from one table. */
const PAGE = 1000;
export const EXPORT_ROW_CAP = 50_000;

type Table =
  | "ht_stays"
  | "ht_stay_charges"
  | "ht_stay_payments"
  | "ht_booking_requests"
  | "ht_night_audits"
  | "ht_rooms"
  | "ht_room_types"
  | "ht_rate_plans"
  | "customers"
  | "customer_balances"
  | "payments"
  | "credit_ledger"
  | "profiles"
  | "repayment_voids"
  | "ht_stay_changes"
  | "ht_stay_reopens"
  | "ht_booking_deposits"
  | "ht_lost_found"
  | "ht_waitlist";

type Query = {
  order(column: string): Query;
  range(from: number, to: number): PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>;
};

export type ExportTable = { rows: Record<string, unknown>[]; truncated: boolean };

export type TenantExportDTO = {
  tenantName: string;
  stays: ExportTable;
  charges: ExportTable;
  stayPayments: ExportTable;
  requests: ExportTable;
  nightAudits: ExportTable;
  rooms: ExportTable;
  roomTypes: ExportTable;
  ratePlans: ExportTable;
  customers: ExportTable;
  balances: ExportTable;
  payments: ExportTable;
  ledger: ExportTable;
  stayChanges: ExportTable;
  stayReopens: ExportTable;
  deposits: ExportTable;
  lostFound: ExportTable;
  waitlist: ExportTable;
  repaymentVoids: ExportTable;
  staff: ExportTable;
};

export type ExportResult = { ok: true; data: TenantExportDTO } | { ok: false; code: "forbidden" | "generic" };

/**
 * Everything this hotel has in Galmee, for the owner to keep or take elsewhere.
 * Row-level security limits every read to the caller's own business; the owner check is
 * here because the file holds every guest's phone, ID number and balance. ID photo paths
 * and the reception Telegram chat are left out on purpose: the file must not open anything.
 */
export async function exportTenantData(): Promise<ExportResult> {
  const session = await getSession();
  if (session.profile.role !== "owner") return { ok: false, code: "forbidden" };
  // Read-only, column lists fixed in this file; a loose builder type covers tables and views alike.
  const db = (await createClient()) as unknown as { from(table: Table): { select(columns: string): Query } };

  async function readAll(table: Table, columns: string, order: string): Promise<ExportTable> {
    // A unique last sort key keeps pages from repeating or skipping rows.
    const keys = order === "id" || !columns.split(", ").includes("id") ? [order] : [order, "id"];
    const sorted = (q: Query) => keys.reduce((acc, k) => acc.order(k), q);
    const rows: Record<string, unknown>[] = [];
    for (let from = 0; from < EXPORT_ROW_CAP; from += PAGE) {
      const to = Math.min(from + PAGE, EXPORT_ROW_CAP) - 1;
      const { data, error } = await sorted(db.from(table).select(columns)).range(from, to);
      if (error) throw new Error(`export_${table}`);
      const page = (data ?? []) as unknown as Record<string, unknown>[];
      rows.push(...page);
      if (page.length < to - from + 1) return { rows, truncated: false };
    }
    // Exactly at the cap: one more read tells whether anything was left out.
    const { data, error } = await sorted(db.from(table).select(order)).range(EXPORT_ROW_CAP, EXPORT_ROW_CAP);
    if (error) throw new Error(`export_${table}`);
    return { rows, truncated: (data ?? []).length > 0 };
  }

  try {
    const [stays, charges, stayPayments, requests, nightAudits, rooms, roomTypes, ratePlans, customers, balances, payments, ledger, staff, repaymentVoids, stayChanges, stayReopens, deposits, lostFound, waitlist] =
      await Promise.all([
        readAll(
          "ht_stays",
          "id, room_id, customer_id, rate_plan_id, status, source, check_in, check_out, checked_in_at, checked_out_at, adults, children, nightly_rate, final_room_total, final_charges_total, final_paid_total, final_balance, id_type, id_number, nationality, coming_from, going_to, purpose, notes, created_by, created_at, client_ref",
          "created_at",
        ),
        readAll("ht_stay_charges", "id, stay_id, kind, description, amount, reverses_id, created_by, created_at, client_ref", "created_at"),
        readAll("ht_stay_payments", "id, stay_id, payment_id, amount, created_at, client_ref, reverses_id, reason, created_by", "created_at"),
        readAll(
          "ht_booking_requests",
          "id, created_at, guest_name, phone, room_type_id, check_in, check_out, adults, message, status, handled_by, stay_id",
          "created_at",
        ),
        readAll("ht_night_audits", "id, business_date, closed_at, closed_by", "business_date"),
        readAll("ht_rooms", "id, number, floor, room_type_id, housekeeping, in_service, notes, created_at", "created_at"),
        readAll("ht_room_types", "id, name, description, capacity, sort_order, created_at", "created_at"),
        readAll("ht_rate_plans", "id, name, room_type_id, nightly_rate, is_default, active, season_from, season_to, created_at", "created_at"),
        readAll("customers", "id, name, phone, credit_limit, notes, created_at", "created_at"),
        readAll("customer_balances", "customer_id, balance, oldest_debt_at", "customer_id"),
        readAll("payments", "id, created_at, customer_id, amount, method, reference, ref_table, ref_id, user_id", "created_at"),
        readAll("credit_ledger", "id, created_at, customer_id, type, amount, due_date, note", "created_at"),
        readAll("profiles", "user_id, full_name", "user_id"),
        readAll("repayment_voids", "id, payment_id, customer_id, amount, reason, created_by_name, created_at", "created_at"),
        readAll(
          "ht_stay_changes",
          "id, stay_id, changed_at, changed_by, old_check_in, new_check_in, old_check_out, new_check_out, old_room_id, new_room_id, old_rate, new_rate",
          "changed_at",
        ),
        readAll("ht_stay_reopens", "id, stay_id, reason, checked_out_at, room_total, charges_total, paid_total, balance, created_by_name, created_at", "created_at"),
        readAll("ht_booking_deposits", "id, stay_id, ref_code, amount, status, pay_txn_ref, payment_id, created_by, created_at, decided_at, decided_by", "created_at"),
        readAll("ht_lost_found", "id, stay_id, found_on, found_by, place, description, status, closed_at, closed_by, close_note, created_at", "created_at"),
        readAll("ht_waitlist", "id, guest_name, guest_phone, check_in, check_out, room_type_id, adults, note, closed_as, closed_at, closed_by, created_by, created_at", "created_at"),
      ]);
    return {
      ok: true,
      data: {
        tenantName: session.tenant.name,
        stays,
        charges,
        stayPayments,
        requests,
        nightAudits,
        rooms,
        roomTypes,
        ratePlans,
        customers,
        balances,
        payments,
        ledger,
        staff,
        repaymentVoids,
        stayChanges,
        stayReopens,
        deposits,
        lostFound,
        waitlist,
      },
    };
  } catch {
    return { ok: false, code: "generic" };
  }
}
