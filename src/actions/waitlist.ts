"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionState } from "@/actions/stays";
import { getUserId } from "@/server/dal/session";
import { addWaiting, closeWaiting, setPeople } from "@/server/dal/waitlist";
import { formToObject, peopleSchema, uuidParam, waitingSchema } from "@/server/validation";

async function requireLogin() {
  if (!(await getUserId())) redirect("/login");
}

export async function addWaitingAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireLogin();
  const parsed = waitingSchema.safeParse(formToObject(formData, ["guestName", "guestPhone", "roomType", "checkIn", "checkOut", "adults", "note"]));
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    return { error: field === "guestPhone" ? "phone" : field === "checkOut" ? "bad_dates" : "form" };
  }
  const result = await addWaiting(parsed.data);
  if (!result.ok) return { error: result.error };
  revalidatePath("/waiting");
  revalidatePath("/desk");
  return { done: true };
}

/** The guest found something else, or does not come. */
export async function dropWaitingAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireLogin();
  const id = String(formData.get("id") ?? "");
  if (!uuidParam.safeParse(id).success) return { error: "form" };
  const result = await closeWaiting(id, "gone");
  if (!result.ok) return { error: result.error };
  revalidatePath("/waiting");
  revalidatePath("/desk");
  return { done: true };
}

export async function setPeopleAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireLogin();
  const parsed = peopleSchema.safeParse(formToObject(formData, ["stay", "adults", "children"]));
  if (!parsed.success) return { error: "form" };
  const result = await setPeople(parsed.data);
  if (!result.ok) return { error: result.error };
  revalidatePath("/", "layout");
  return { done: true };
}
