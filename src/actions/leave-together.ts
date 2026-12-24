"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as hotel from "@/server/dal/hotel";
import { getUserId } from "@/server/dal/session";
import { leaveTogetherSchema } from "@/server/validation";

export type LeaveTogetherState = { refused: { stay: string; error: string }[] } | undefined;

/**
 * Closes several paid rooms of one guest. No money is taken here: a room somebody charged in the meantime is refused by the
 * database and named, the others are closed. Sending it again leaves a closed room as it is.
 */
export async function leaveTogetherAction(input: unknown): Promise<LeaveTogetherState> {
  if (!(await getUserId())) redirect("/login");
  const parsed = leaveTogetherSchema.safeParse(input);
  if (!parsed.success) return { refused: [{ stay: "", error: "form" }] };
  const refused: { stay: string; error: string }[] = [];
  for (const stay of parsed.data.rooms) {
    const res = await hotel.checkOutStay({ stay, amount: 0, method: "cash", leaveBalance: false });
    if (!res.ok) refused.push({ stay, error: res.error });
  }
  revalidatePath("/", "layout");
  if (refused.length > 0) return { refused };
  redirect(`/stays/${parsed.data.stay}/together`);
}
