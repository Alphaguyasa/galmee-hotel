const KNOWN = [
  "room_taken",
  "room_out_of_service",
  "bad_dates",
  "check_in_today_only",
  "too_early",
  "rate_override_not_allowed",
  "rate_not_found",
  "guest_required",
  "bad_status",
  "balance_due",
  "overpayment",
  "bad_amount",
  "already_reversed",
  "not_allowed",
  "not_demo_tenant",
  "already_loaded",
  "request_not_found",
  "rate_limited",
  "already_closed",
  "id_number_required",
  "too_long",
  "too_late",
  "invalid_photo_path",
  "no_telebirr",
  "no_phone",
  "deposit_open",
  "deposit_paid",
  "deposit_not_found",
  "already_decided",
  "txn_ref_required",
  "reason_required",
] as const;

export type HotelErrorKey = (typeof KNOWN)[number] | "room_exists" | "type_exists" | "slug_taken" | "plan_exists" | "default_inactive" | "site_first" | "season_half" | "seasonal_not_usual" | "phone_of_other" | "room_in_use" | "locked" | "generic";

/** Turns a database error message into a translation key; anything unknown stays generic. */
export function hotelErrorKey(message: string | undefined): HotelErrorKey {
  if (/^(locked|paused)$/.test(message?.trim() ?? "")) return "locked";
  return KNOWN.find((code) => message?.includes(code)) ?? "generic";
}
