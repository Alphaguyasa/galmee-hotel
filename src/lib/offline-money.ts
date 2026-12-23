import { z } from "zod";
import { isIdPhotoPathFor } from "@/lib/id-photo";
import { plainTyped } from "@/lib/galmee/typed-number";

/** Numbers as people type them: "1,250.50" and "12,5". */
const typed = <T extends z.ZodType>(number: T) => z.preprocess(plainTyped, number);

/**
 * Calls that may wait on this phone for the network. Payments and charges are idempotent on
 * `p_client_ref`; check-in accepts it and is safe to repeat (same details written again, a stay
 * already in the house is left as it is). A room marked clean is clean however often it is said, so that call takes no
 * reference.
 */
export const QUEUEABLE_RPCS = ["ht_pay_stay", "ht_add_charge", "ht_set_guest_id", "ht_set_housekeeping"] as const;
export type QueueableRpc = (typeof QUEUEABLE_RPCS)[number];
export type MoneyRpc = Exclude<QueueableRpc, "ht_set_guest_id" | "ht_set_housekeeping">;

/** The queue gives every entry a `p_client_ref`; the housekeeping call has no such argument. */
export function toRpcArgs(rpc: string, args: Record<string, unknown>): Record<string, unknown> {
  return rpc === "ht_set_housekeeping" ? { p_room: args.p_room, p_state: args.p_state } : args;
}

/** Rooms marked clean on this phone and not sent yet. */
export function waitingClean(entries: readonly { rpc: string; args: Record<string, unknown>; state: string }[]): Set<string> {
  return new Set(entries.filter((e) => e.state === "pending" && e.rpc === "ht_set_housekeeping" && e.args.p_state === "clean").map((e) => String(e.args.p_room)));
}

const uuid = z.string().uuid();
const money = typed(z.coerce.number().positive().max(100_000_000));
const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : undefined));

const payment = z.object({
  stay: uuid,
  amount: money,
  method: z.enum(["cash", "telebirr", "cbe_birr", "bank", "other"]),
  reference: text(80),
  clientRef: uuid,
});

const charge = z.object({
  stay: uuid,
  kind: z.enum(["food", "drink", "laundry", "other"]),
  description: text(200),
  amount: money,
  clientRef: uuid,
});

/**
 * Turns the stay page's payment or charge form into the RPC arguments, with the
 * form's `client_ref`, so a payment that reached the server but lost its answer
 * is not written twice when its queued copy replays. Null when the form is invalid.
 */
export function moneyRpcArgs(rpc: MoneyRpc, form: Record<string, unknown>): Record<string, unknown> | null {
  if (rpc === "ht_pay_stay") {
    const p = payment.safeParse(form);
    if (!p.success) return null;
    return { p_stay: p.data.stay, p_amount: p.data.amount, p_method: p.data.method, p_reference: p.data.reference, p_client_ref: p.data.clientRef };
  }
  const c = charge.safeParse(form);
  if (!c.success) return null;
  return { p_stay: c.data.stay, p_kind: c.data.kind, p_description: c.data.description, p_amount: c.data.amount, p_client_ref: c.data.clientRef };
}

/** The amount of a queued entry, for its line in the waiting list. */
export function queuedAmount(args: Record<string, unknown>): number {
  const n = Number(args.p_amount);
  return Number.isFinite(n) ? n : 0;
}

const checkIn = z
  .object({
    stay: uuid,
    idType: z.enum(["kebele", "national", "passport", "driving", "other"]),
    idNumber: z.string().trim().min(2).max(40),
    nationality: text(60),
    comingFrom: text(80),
    goingTo: text(80),
    purpose: text(80),
    photoPath: text(200),
    clientRef: uuid,
  })
  .refine((v) => v.photoPath === undefined || isIdPhotoPathFor(v.photoPath, v.stay));

/**
 * Turns the stay page's check-in form into `ht_set_guest_id` arguments (register details and
 * check-in in one call), so it can wait in the queue like a payment. Null when the form is invalid.
 */
export function checkInRpcArgs(form: Record<string, unknown>): Record<string, unknown> | null {
  const c = checkIn.safeParse(form);
  if (!c.success) return null;
  return {
    p_stay: c.data.stay,
    p_id_type: c.data.idType,
    p_id_number: c.data.idNumber,
    p_nationality: c.data.nationality,
    p_coming_from: c.data.comingFrom,
    p_going_to: c.data.goingTo,
    p_purpose: c.data.purpose,
    p_photo_path: c.data.photoPath,
    p_check_in: true,
    p_client_ref: c.data.clientRef,
  };
}

/** What a waiting entry is, for its line in the list on this phone. */
export function queuedKind(rpc: string): "payment" | "charge" | "checkIn" | "clean" {
  if (rpc === "ht_set_housekeeping") return "clean";
  return rpc === "ht_add_charge" ? "charge" : rpc === "ht_set_guest_id" ? "checkIn" : "payment";
}

export type StayWaiting = {
  payments: number;
  charges: number;
  checkIn: boolean;
  /** One line per waiting entry, oldest first. */
  lines: { kind: "payment" | "charge" | "checkIn"; amount: number }[];
};

/**
 * What still waits on this phone for one stay. The stay page is drawn from the server (or its
 * saved copy offline), so without this a payment taken offline is invisible there and could be
 * taken a second time.
 */
export function waitingForStay(entries: readonly { rpc: string; args: Record<string, unknown>; state: string }[], stayId: string): StayWaiting {
  const out: StayWaiting = { payments: 0, charges: 0, checkIn: false, lines: [] };
  for (const e of entries) {
    if (e.state !== "pending" || e.args.p_stay !== stayId) continue;
    const kind = queuedKind(e.rpc);
    if (kind === "clean") continue;
    const amount = kind === "checkIn" ? 0 : queuedAmount(e.args);
    if (kind === "payment") out.payments += amount;
    else if (kind === "charge") out.charges += amount;
    else out.checkIn = true;
    out.lines.push({ kind, amount });
  }
  out.payments = Math.round(out.payments * 100) / 100;
  out.charges = Math.round(out.charges * 100) / 100;
  return out;
}
