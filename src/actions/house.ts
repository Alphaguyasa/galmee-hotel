"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/actions/stays";
import { saveHouse } from "@/server/dal/house";
import { getSession } from "@/server/dal/session";
import { formToObject, houseSchema } from "@/server/validation";

export async function saveHouseAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { profile } = await getSession();
  if (profile.role === "staff") return { error: "not_allowed" };
  const parsed = houseSchema.safeParse(formToObject(formData, ["wifiName", "wifiPassword", "breakfast", "leaveBy", "notes"]));
  if (!parsed.success) return { error: parsed.error.issues[0]?.path[0] === "wifiPassword" ? "wifi" : "too_long" };
  const result = await saveHouse(parsed.data);
  if (!result.ok) return { error: result.error };
  revalidatePath("/settings");
  return { done: true };
}
