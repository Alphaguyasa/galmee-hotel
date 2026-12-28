"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as hotel from "@/server/dal/hotel";
import { reopenStay } from "@/server/dal/stay-reopens";
import { changeStay } from "@/server/dal/stay-changes";
import { getUserId } from "@/server/dal/session";
import { closeWaiting } from "@/server/dal/waitlist";
import {
  changeStaySchema,
  checkOutSchema,
  formToObject,
  newStaySchema, reopenStaySchema,
  reversePaymentSchema,
  uuidParam,
} from "@/server/validation";
import { getTranslations } from "next-intl/server";
import type { TapAnswer } from "@/components/galmee/tap-form";

/** `error` is a key in the `errors` message namespace. */
export type ActionState = { error?: string; /** The name an error speaks of. */ who?: string; done?: boolean } | undefined;

// Server Actions are public endpoints: every one checks the login, validates, and the RPCs re-check tenant and role.
async function requireLogin() {
  if (!(await getUserId())) redirect("/login");
}

/** A button's answer: nothing when it worked, else the reason in the reader's language. */
async function tapped(result: hotel.MutationResult): Promise<TapAnswer> {
  return result.ok ? undefined : { error: (await getTranslations("errors"))(result.error, { who: "" }) };
}

function refresh(stay: string) {
  revalidatePath("/");
  revalidatePath(`/stays/${stay}`);
}

export async function createStayAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireLogin();
  const parsed = newStaySchema.safeParse({
    ...formToObject(formData, ["room", "guestName", "guestPhone", "checkIn", "checkOut", "adults", "children", "nightlyRate", "ratePlan", "source", "clientRef", "request", "customer"]),
    checkInNow: formData.get("checkInNow") ?? "off",
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.path[0] === "guestPhone" ? "phone" : "form" };

  const result = await hotel.createStay(parsed.data);
  if (!result.ok) return { error: result.error, who: "who" in result ? result.who : undefined };
  revalidatePath("/");
  revalidatePath("/requests");
  // Came from the waiting list: the room is booked, whatever becomes of the line.
  const waiting = String(formData.get("waiting") ?? "");
  if (uuidParam.safeParse(waiting).success) await closeWaiting(waiting, "booked").catch(() => undefined);
  redirect(`/stays/${result.data}`);
}

export async function reverseChargeAction(stay: string, charge: string): Promise<TapAnswer> {
  await requireLogin();
  if (!uuidParam.safeParse(stay).success || !uuidParam.safeParse(charge).success) return;
  const result = await hotel.reverseCharge(charge);
  refresh(stay);
  return tapped(result);
}

export async function reversePaymentAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireLogin();
  const parsed = reversePaymentSchema.safeParse(formToObject(formData, ["stay", "payment", "reason"]));
  if (!parsed.success) return { error: "reason_required" };
  const result = await hotel.reversePayment(parsed.data.payment, parsed.data.reason);
  if (!result.ok) return { error: result.error };
  refresh(parsed.data.stay);
  return { done: true };
}

/** A check-out by mistake is undone: the guest is in the house again. Owner and managers; the database checks the same. */
export async function reopenStayAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireLogin();
  const parsed = reopenStaySchema.safeParse(formToObject(formData, ["stay", "reason"]));
  if (!parsed.success) return { error: "reason_required" };
  const result = await reopenStay(parsed.data.stay, parsed.data.reason);
  if (!result.ok) return { error: result.error };
  revalidatePath("/", "layout");
  return { done: true };
}

export async function checkOutAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireLogin();
  const parsed = checkOutSchema.safeParse({
    ...formToObject(formData, ["stay", "amount", "method", "reference"]),
    leaveBalance: formData.get("leaveBalance") ?? "off",
  });
  if (!parsed.success) return { error: "form" };
  const result = await hotel.checkOutStay(parsed.data);
  if (!result.ok) return { error: result.error };
  refresh(parsed.data.stay);
  // Straight to the folio, ready to print or send to the guest.
  redirect(`/stays/${parsed.data.stay}/receipt`);
}

export async function changeStayAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireLogin();
  const parsed = changeStaySchema.safeParse(formToObject(formData, ["stay", "checkIn", "checkOut", "room", "nightlyRate"]));
  if (!parsed.success) return { error: parsed.error.issues[0]?.path[0] === "checkOut" ? "bad_dates" : "form" };
  const result = await changeStay(parsed.data);
  if (!result.ok) return { error: result.error };
  refresh(parsed.data.stay);
  return { done: true };
}

export async function cancelStayAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireLogin();
  const stay = String(formData.get("stay") ?? "");
  if (!uuidParam.safeParse(stay).success) return { error: "form" };
  const result = await hotel.cancelStay(stay, formData.get("noShow") === "on");
  if (!result.ok) return { error: result.error };
  refresh(stay);
  return { done: true };
}

export async function loadDemoDataAction(): Promise<ActionState> {
  await requireLogin();
  const result = await hotel.loadDemoData();
  if (!result.ok) return { error: result.error };
  revalidatePath("/");
  return { done: true };
}

export async function declineRequestAction(id: string): Promise<TapAnswer> {
  await requireLogin();
  if (!uuidParam.safeParse(id).success) return;
  const result = await hotel.declineRequest(id);
  revalidatePath("/requests");
  return tapped(result);
}

/** Closes the hotel day and opens the night report, ready to print. */
export async function closeNightAction(): Promise<ActionState> {
  await requireLogin();
  const result = await hotel.closeNight();
  if (!result.ok) return { error: result.error };
  revalidatePath("/night-audit");
  redirect(`/night-audit/${result.data}`);
}
