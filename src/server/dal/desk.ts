import "server-only";
import { deskLists, type DeskLists } from "@/lib/desk-list";
import { readPages } from "@/lib/read-pages";
import { addDays } from "@/lib/room-board";
import { createClient } from "@/lib/supabase/server";

export type DeskStayDTO = {
  id: string;
  status: string;
  checkIn: string;
  checkOut: string;
  room: string;
  /** The room still has to be cleaned before somebody can move in. */
  dirty: boolean;
  guest: string;
  phone: string | null;
  people: number;
  /** What a leaving guest still has to pay; null when it could not be read. */
  balance: number | null;
  depositPaid: number | null;
};

/** The day at the desk: who leaves (and owes what), who arrives (deposit paid, room clean), who comes tomorrow. */
export async function getDeskLists(today: string): Promise<DeskLists<DeskStayDTO>> {
  const supabase = await createClient();
  const { rows } = await readPages(
    (from, to) =>
      supabase
        .from("ht_stays")
        .select("id, status, check_in, check_out, adults, children, customers(name, phone), ht_rooms(number, housekeeping)")
        .or(`and(status.eq.in_house,check_out.lte.${today}),and(status.eq.reserved,check_in.lte.${addDays(today, 1)})`)
        .order("id")
        .range(from, to),
    2000,
  );
  const lists = deskLists(
    rows.map((s) => ({
      id: s.id,
      status: s.status,
      checkIn: s.check_in,
      checkOut: s.check_out,
      room: s.ht_rooms?.number ?? "",
      dirty: s.ht_rooms?.housekeeping === "dirty",
      guest: s.customers?.name ?? "",
      phone: s.customers?.phone ?? null,
      people: s.adults + s.children,
      balance: null as number | null,
      depositPaid: null as number | null,
    })),
    today,
  );
  const comingIds = [...lists.arriving, ...lists.tomorrow].map((s) => s.id);
  const [balances, deposits] = await Promise.all([
    Promise.all(
      lists.leaving.map(async (s) => {
        const { data, error } = await supabase.rpc("ht_stay_totals", { p_stay: s.id });
        return error || !data?.[0] ? null : Number(data[0].balance);
      }),
    ),
    comingIds.length ? supabase.from("ht_booking_deposits").select("stay_id, amount").eq("status", "paid").in("stay_id", comingIds.slice(0, 200)) : null,
  ]);
  if (deposits?.error) throw new Error("desk_deposits_failed");
  const paid = new Map((deposits?.data ?? []).map((d) => [d.stay_id, Number(d.amount)]));
  const withDeposit = <T extends DeskStayDTO>(s: T): T => ({ ...s, depositPaid: paid.get(s.id) ?? null });
  return {
    leaving: lists.leaving.map((s, i) => ({ ...s, balance: balances[i] })),
    arriving: lists.arriving.map(withDeposit),
    tomorrow: lists.tomorrow.map(withDeposit),
  };
}
