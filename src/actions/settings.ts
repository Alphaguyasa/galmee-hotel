"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionState } from "@/actions/stays";
import { checkSeason } from "@/lib/rate-plans";
import * as hotel from "@/server/dal/hotel";
import { getSession } from "@/server/dal/session";
import { roomNumbers } from "@/lib/room-numbers";
import { editRoomSchema, editRoomTypeSchema, formToObject, ratePlanPriceSchema, ratePlanSchema, ratePlanSeasonSchema, rateSchema, roomSchema, roomToFixSchema, roomTypeSchema, siteSchema, uuidParam } from "@/server/validation";
import { getTranslations } from "next-intl/server";
import type { TapAnswer } from "@/components/galmee/tap-form";

// RLS already limits these writes to owners and managers; this returns a clear message first.
async function requireManager(): Promise<boolean> {
  const { profile } = await getSession();
  return profile.role !== "staff";
}

/** A button's answer: nothing when it worked, else the reason in the reader's language. */
async function tapped(result: hotel.MutationResult): Promise<TapAnswer> {
  return result.ok ? undefined : { error: (await getTranslations("errors"))(result.error, { who: "" }) };
}

function refresh() {
  revalidatePath("/settings");
  revalidatePath("/settings/rates");
  revalidatePath("/");
}

export async function addRoomTypeAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await requireManager())) return { error: "not_allowed" };
  const parsed = roomTypeSchema.safeParse(formToObject(formData, ["name", "capacity", "rate"]));
  if (!parsed.success) return { error: "form" };
  const result = await hotel.addRoomType(parsed.data);
  if (!result.ok) return { error: result.error };
  refresh();
  return { done: true };
}

export async function setRateAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await requireManager())) return { error: "not_allowed" };
  const parsed = rateSchema.safeParse(formToObject(formData, ["roomType", "rate"]));
  if (!parsed.success) return { error: "form" };
  const result = await hotel.setDefaultRate(parsed.data.roomType, parsed.data.rate);
  if (!result.ok) return { error: result.error };
  refresh();
  return { done: true };
}

export async function addRatePlanAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await requireManager())) return { error: "not_allowed" };
  const parsed = ratePlanSchema.safeParse(formToObject(formData, ["roomType", "name", "rate", "seasonFrom", "seasonTo"]));
  if (!parsed.success) return { error: "form" };
  const season = checkSeason(parsed.data.seasonFrom, parsed.data.seasonTo);
  if (!season.ok) return { error: season.error };
  const { roomType, name, rate } = parsed.data;
  const result = await hotel.addRatePlan({ roomType, name, rate, seasonFrom: season.from, seasonTo: season.to });
  if (!result.ok) return { error: result.error };
  refresh();
  return { done: true };
}

export async function setRatePlanPriceAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await requireManager())) return { error: "not_allowed" };
  const parsed = ratePlanPriceSchema.safeParse(formToObject(formData, ["plan", "rate"]));
  if (!parsed.success) return { error: "form" };
  const result = await hotel.setRatePlanPrice(parsed.data.plan, parsed.data.rate);
  if (!result.ok) return { error: result.error };
  refresh();
  return { done: true };
}

export async function setRatePlanSeasonAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await requireManager())) return { error: "not_allowed" };
  const parsed = ratePlanSeasonSchema.safeParse(formToObject(formData, ["plan", "seasonFrom", "seasonTo"]));
  if (!parsed.success) return { error: "form" };
  // "Clear dates" sends the same form with both dates emptied.
  const clear = formData.get("clear") === "1";
  const season = clear ? ({ ok: true, from: null, to: null } as const) : checkSeason(parsed.data.seasonFrom, parsed.data.seasonTo);
  if (!season.ok) return { error: season.error };
  const result = await hotel.setRatePlanSeason(parsed.data.plan, season.from, season.to);
  if (!result.ok) return { error: result.error };
  refresh();
  return { done: true };
}

export async function setRatePlanActiveAction(plan: string, active: boolean): Promise<TapAnswer> {
  if (!(await requireManager())) redirect("/");
  if (!uuidParam.safeParse(plan).success) return;
  const result = await hotel.setRatePlanActive(plan, active);
  refresh();
  return tapped(result);
}

export async function makeRatePlanDefaultAction(plan: string): Promise<TapAnswer> {
  if (!(await requireManager())) redirect("/");
  if (!uuidParam.safeParse(plan).success) return;
  const result = await hotel.makeRatePlanDefault(plan);
  refresh();
  revalidatePath("/h/[slug]", "page");
  return tapped(result);
}

export async function addRoomAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await requireManager())) return { error: "not_allowed" };
  const parsed = roomSchema.safeParse(formToObject(formData, ["number", "roomType", "floor"]));
  const numbers = parsed.success ? roomNumbers(parsed.data.number) : null;
  if (!parsed.success || !numbers) return { error: "form" };
  const result = await hotel.addRooms({ numbers, roomType: parsed.data.roomType, floor: parsed.data.floor });
  if (!result.ok) return { error: result.error };
  refresh();
  return { done: true };
}

/** A room typed wrong, moved to another kind or floor. Stays keep the price they were booked at. */
export async function editRoomAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await requireManager())) return { error: "not_allowed" };
  const parsed = editRoomSchema.safeParse(formToObject(formData, ["room", "number", "roomType", "floor"]));
  if (!parsed.success) return { error: "form" };
  const result = await hotel.editRoom(parsed.data);
  if (!result.ok) return { error: result.error };
  refresh();
  return { done: true };
}

export async function roomToFixAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await requireManager())) return { error: "not_allowed" };
  const parsed = roomToFixSchema.safeParse({ ...formToObject(formData, ["room", "toFix"]), closed: formData.get("closed") ?? "off" });
  if (!parsed.success) return { error: "form" };
  const { room, toFix, closed } = parsed.data;
  const result = await hotel.setRoomToFix({ room, toFix, inService: !closed });
  if (!result.ok) return { error: result.error };
  revalidatePath("/", "layout");
  return { done: true };
}

/** The name, how many it sleeps, and what the website says about it. */
export async function editRoomTypeAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await requireManager())) return { error: "not_allowed" };
  const parsed = editRoomTypeSchema.safeParse(formToObject(formData, ["roomType", "name", "capacity", "description"]));
  if (!parsed.success) return { error: "form" };
  const result = await hotel.editRoomType(parsed.data);
  if (!result.ok) return { error: result.error };
  refresh();
  return { done: true };
}

export async function setRoomServiceAction(room: string, inService: boolean): Promise<TapAnswer> {
  if (!(await requireManager())) redirect("/");
  if (!uuidParam.safeParse(room).success) return;
  const result = await hotel.setRoomInService(room, inService);
  refresh();
  return tapped(result);
}

export async function saveSiteAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { profile, tenant } = await getSession();
  if (profile.role === "staff") return { error: "not_allowed" };
  const parsed = siteSchema.safeParse({
    ...formToObject(formData, ["slug", "displayName", "headline", "about", "address", "phone", "receptionTelegram"]),
    published: formData.get("published") ?? "off",
  });
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    return { error: field === "phone" ? "phone" : field === "slug" ? "slug" : field === "receptionTelegram" ? "telegram" : "form" };
  }
  const result = await hotel.saveSiteSettings(tenant.id, parsed.data);
  if (!result.ok) return { error: result.error };
  revalidatePath("/settings");
  revalidatePath(`/h/${parsed.data.slug}`);
  return { done: true };
}
