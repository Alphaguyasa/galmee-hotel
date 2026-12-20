"use server";

import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { isLocale } from "@/i18n/config";
import { lostFoundMessage } from "@/lib/lost-found";
import { addLostItem, closeLostItem, type LostFoundResult, lostItemDescription, notifyLostItem } from "@/server/dal/lost-found";
import { getSession } from "@/server/dal/session";

const addSchema = z.object({
  stayId: z.uuid().nullable(),
  place: z.string().trim().max(60),
  description: z.string().trim().min(2).max(200),
});

export async function addLostItemAction(input: unknown): Promise<LostFoundResult> {
  const parsed = addSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: "bad_input" };
  const r = await addLostItem(parsed.data);
  if (r.ok) revalidatePath("/lost-found");
  return r;
}

/** Composes the guest message on the server from the stored item and sends it once. */
export async function notifyLostItemAction(id: unknown): Promise<LostFoundResult> {
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) return { ok: false, code: "not_found" };
  const [{ tenant }, item, raw] = await Promise.all([getSession(), lostItemDescription(parsed.data), getLocale()]);
  if (!item) return { ok: false, code: "not_found" };
  const body = lostFoundMessage(isLocale(raw) ? raw : "am", tenant.name, item);
  const r = await notifyLostItem(parsed.data, body);
  if (r.ok) revalidatePath("/lost-found");
  return r;
}

const closeSchema = z.object({ id: z.uuid(), outcome: z.enum(["returned", "disposed"]), note: z.string().trim().max(200) });

export async function closeLostItemAction(input: unknown): Promise<LostFoundResult> {
  const parsed = closeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: "bad_input" };
  const r = await closeLostItem(parsed.data.id, parsed.data.outcome, parsed.data.note);
  if (r.ok) revalidatePath("/lost-found");
  return r;
}
