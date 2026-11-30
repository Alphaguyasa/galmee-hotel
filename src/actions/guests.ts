"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionState } from "@/actions/stays";
import * as hotel from "@/server/dal/hotel";
import { getUserId } from "@/server/dal/session";
import { formToObject, repaymentSchema } from "@/server/validation";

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
