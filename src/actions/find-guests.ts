"use server";

import { findGuests } from "@/server/dal/hotel";
import { getUserId } from "@/server/dal/session";

export type GuestHit = { id: string; name: string; phone: string | null; balance: number; lastStay: string | null };

/** Guests of this hotel whose name or phone fits what reception is typing; the database shows each hotel only its own. */
export async function findGuestsAction(q: string): Promise<GuestHit[]> {
  if (typeof q !== "string" || !(await getUserId())) return [];
  const term = q.trim().slice(0, 60);
  return term.length < 3 ? [] : findGuests(term);
}
