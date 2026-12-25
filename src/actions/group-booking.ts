"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { pickedRooms, type GroupResult } from "@/lib/group-booking";
import * as hotel from "@/server/dal/hotel";
import { getUserId } from "@/server/dal/session";
import { roomRef } from "@/server/room-ref";
import { groupBookingSchema, uuidParam } from "@/server/validation";

export type GroupState = { error?: string; /** The name an error speaks of. */ who?: string; done?: boolean; result?: GroupResult } | undefined;

/** Books every ticked room for one guest. A room taken in the meantime is named; the others stay booked. */
export async function bookGroupAction(_prev: GroupState, formData: FormData): Promise<GroupState> {
  if (!(await getUserId())) redirect("/login");
  const rooms = pickedRooms(formData.entries());
  if (!rooms || rooms.some((r) => !uuidParam.safeParse(r.room).success)) return { error: "pick_rooms" };
  const parsed = groupBookingSchema.safeParse(Object.fromEntries(["guestName", "guestPhone", "checkIn", "checkOut", "source", "clientRef", "customer"].map((k) => [k, formData.get(k) ?? ""])));
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    return { error: field === "guestPhone" ? "phone" : field === "checkOut" ? "bad_dates" : "form" };
  }
  const { clientRef, customer: known, ...booking } = parsed.data;
  const result: GroupResult = { booked: [], refused: [] };
  let customer = known;
  // One after the other: the first booking finds or adds the guest, the others go on the same guest.
  for (const { room, adults } of rooms) {
    const res = await hotel.createStay({ ...booking, room, adults, children: 0, checkInNow: false, clientRef: roomRef(clientRef, room), customer });
    // The same guest for every room, so the same answer: nothing is booked yet.
    if (!res.ok && "who" in res) return { error: res.error, who: res.who };
    if (!res.ok) {
      result.refused.push({ room, error: res.error });
      continue;
    }
    result.booked.push({ room, stay: res.data });
    customer ??= (await hotel.getStay(res.data))?.customerId;
  }
  revalidatePath("/");
  if (result.booked.length === 0) return { error: result.refused[0].error };
  return { done: true, result };
}
