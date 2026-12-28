"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionState } from "@/actions/stays";
import * as deposits from "@/server/dal/deposits";
import { getSession, getUserId } from "@/server/dal/session";
import { depositConfirmSchema, depositRequestSchema, depositSettingsSchema, formToObject, telegramChat, uuidParam } from "@/server/validation";
import { getTranslations } from "next-intl/server";
import type { TapAnswer } from "@/components/galmee/tap-form";
import type { MutationResult } from "@/server/dal/hotel";

/** A button's answer: nothing when it worked, else the reason in the reader's language. */
async function tapped(result: MutationResult): Promise<TapAnswer> {
  return result.ok ? undefined : { error: (await getTranslations("errors"))(result.error, { who: "" }) };
}

function refresh(stay: string) {
  revalidatePath("/");
  revalidatePath("/requests");
  revalidatePath(`/stays/${stay}`);
}

export async function requestDepositAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await getUserId())) redirect("/login");
  const parsed = depositRequestSchema.safeParse(formToObject(formData, ["stay", "amount"]));
  if (!parsed.success) return { error: parsed.error.issues[0]?.path[0] === "amount" ? "bad_amount" : "form" };
  const result = await deposits.requestDeposit(parsed.data.stay, parsed.data.amount);
  if (!result.ok) return { error: result.error };
  refresh(parsed.data.stay);
  return { done: true };
}

export async function confirmDepositAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await getUserId())) redirect("/login");
  const parsed = depositConfirmSchema.safeParse(formToObject(formData, ["stay", "deposit", "txnRef"]));
  if (!parsed.success) return { error: parsed.error.issues[0]?.path[0] === "txnRef" ? "txn_ref_required" : "form" };
  const result = await deposits.confirmDeposit(parsed.data.deposit, parsed.data.txnRef);
  if (!result.ok) return { error: result.error };
  refresh(parsed.data.stay);
  return { done: true };
}

export async function cancelDepositAction(stay: string, deposit: string): Promise<TapAnswer> {
  if (!(await getUserId())) redirect("/login");
  if (!uuidParam.safeParse(stay).success || !uuidParam.safeParse(deposit).success) return;
  const result = await deposits.cancelDeposit(deposit);
  refresh(stay);
  return tapped(result);
}

export async function saveDepositSettingsAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { profile, tenant } = await getSession();
  if (profile.role === "staff") return { error: "not_allowed" };
  const parsed = depositSettingsSchema.safeParse(formToObject(formData, ["telebirrNumber", "telebirrName", "amount", "hours"]));
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    return { error: field === "telebirrNumber" ? "phone" : field === "amount" ? "bad_amount" : "form" };
  }
  const result = await deposits.saveDepositSettings(tenant.id, parsed.data);
  if (!result.ok) return { error: result.error };
  revalidatePath("/settings");
  return { done: true };
}

export async function saveKitchenTelegramAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { profile, tenant } = await getSession();
  if (profile.role === "staff") return { error: "not_allowed" };
  const parsed = telegramChat.safeParse(formData.get("kitchenTelegram") ?? "");
  if (!parsed.success) return { error: "telegram" };
  const result = await deposits.saveKitchenTelegram(tenant.id, parsed.data);
  if (!result.ok) return { error: result.error };
  revalidatePath("/settings");
  return { done: true };
}
