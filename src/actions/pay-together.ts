"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as hotel from "@/server/dal/hotel";
import { getUserId } from "@/server/dal/session";
import { roomRef } from "@/server/room-ref";
import { payTogetherSchema } from "@/server/validation";

export type PayTogetherState = { error?: string; done?: boolean } | undefined;

/**
 * Records one payment over several rooms, a part for each. The parts are decided on the screen and sent along, so sending
 * the same form again (the answer never came) finds every part by its reference instead of splitting what is left anew.
 */
export async function payTogetherAction(input: unknown): Promise<PayTogetherState> {
  if (!(await getUserId())) redirect("/login");
  const parsed = payTogetherSchema.safeParse(input);
  if (!parsed.success) return { error: "bad_amount" };
  const { parts, method, reference, clientRef } = parsed.data;
  let error: string | undefined;
  let written = 0;
  for (const p of parts) {
    const res = await hotel.payStay({ ...p, method, reference, clientRef: roomRef(clientRef, p.stay) });
    if (!res.ok) {
      error = res.error;
      break;
    }
    written += 1;
  }
  revalidatePath("/", "layout");
  if (error) return { error: written > 0 ? "part_paid" : error };
  return { done: true };
}
