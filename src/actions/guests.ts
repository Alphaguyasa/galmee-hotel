"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { ActionState } from "@/actions/stays";
import { cleanReason, type VoidResult } from "@/lib/galmee/repayment-void";
import { voidRepayment } from "@/server/dal/repayment-voids";
import * as hotel from "@/server/dal/hotel";
import { MAX_IMPORT_CHARS, planImport } from "@/lib/guest-import";
import { getSession, getUserId } from "@/server/dal/session";
import { formToObject, guestEditSchema, repaymentSchema } from "@/server/validation";

/** Payment on a guest's credit balance. Any member may take it; the RPC re-checks the tenant. */
export async function payBalanceAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await getUserId())) redirect("/login");
  const parsed = repaymentSchema.safeParse(formToObject(formData, ["customer", "amount", "method", "reference", "clientRef"]));
  if (!parsed.success) return { error: parsed.error.issues[0]?.path[0] === "amount" ? "bad_amount" : "form" };
  const result = await hotel.recordRepayment(parsed.data);
  if (!result.ok) return { error: result.error };
  revalidatePath(`/guests/${parsed.data.customer}`);
  revalidatePath("/guests");
  return { done: true };
}

/** Takes back a payment on a balance written down by mistake. Owner and managers; the database checks the same. */
export async function takeRepaymentBack(paymentId: string, reason: string): Promise<VoidResult> {
  const { profile } = await getSession();
  if (profile.role !== "owner" && profile.role !== "manager") return { ok: false, problem: "notAllowed" };
  const id = z.uuid().safeParse(paymentId);
  const why = cleanReason(reason);
  if (!id.success) return { ok: false, problem: "notFound" };
  if (!why) return { ok: false, problem: "reason" };
  const result = await voidRepayment(id.data, why);
  if (result.ok) revalidatePath("/", "layout");
  return result;
}

/** Corrects a guest's name or phone (owner and managers; the database allows nobody else). */
export async function editGuestAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { profile } = await getSession();
  if (profile.role === "staff") return { error: "not_allowed" };
  const parsed = guestEditSchema.safeParse(formToObject(formData, ["customer", "name", "phone"]));
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    return { error: field === "phone" ? "phone" : field === "name" ? "guest_required" : "form" };
  }
  const result = await hotel.updateGuest(parsed.data);
  if (!result.ok) return { error: result.error };
  revalidatePath("/", "layout");
  return { done: true };
}

export type ImportState = { error?: string; added?: number; skipped?: number } | undefined;

/** Adds the guests of a CSV file. The file is read again here; nothing from the browser preview is trusted. */
export async function importGuestsAction(_prev: ImportState, formData: FormData): Promise<ImportState> {
  const { profile } = await getSession();
  if (profile.role === "staff") return { error: "errorRole" };

  const csv = formData.get("csv");
  if (typeof csv !== "string" || csv.trim() === "") return { error: "errorEmpty" };
  if (csv.length > MAX_IMPORT_CHARS) return { error: "errorTooBig" };

  const known = await hotel.listKnownGuests();
  const plan = planImport(csv, known.phones, known.namesWithoutPhone);
  if (plan.rows.length === 0) return { error: "errorNothing" };
  const added = await hotel.addGuests(plan.rows);
  if (added === null) return { error: "errorSave" };
  revalidatePath("/guests");
  return { added, skipped: plan.problems.length };
}
