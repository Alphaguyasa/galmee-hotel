import "server-only";
import { phoneSearch } from "@/lib/phone";
import type { EarningStay } from "@/lib/room-earnings";
import type { RoomBill } from "@/lib/group-bill";
import { usualCharges, type UsualCharge } from "@/lib/usual-charges";
import { stayPayments, type StayPayment, type StayPaymentRow } from "@/lib/stay-payments";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { hotelErrorKey, type HotelErrorKey } from "@/lib/hotel-errors";
import type { BoardStatus } from "@/lib/room-board";
import { addDays, addisToday, addOverdueNights, stillHere } from "@/lib/room-board";
import { parseNightReport, type NightReport } from "@/lib/night-audit";
import { recentDistinct, type RegisterSuggestionsDTO } from "@/lib/guest-register";
import { breakfastList, type BreakfastList } from "@/lib/breakfast";
import { occupancyForecast, yearAgo, type ForecastStay, type OccupancyForecast } from "@/lib/occupancy-forecast";
import { ethiopianYearRange, heatYear, type HeatYear } from "@/lib/heat-calendar";
import { statementLines, type StatementLineDTO } from "@/lib/statement";
import { readPages } from "@/lib/read-pages";
import { sameName } from "@/lib/same-name";
import { pendingSyncNotice, type PendingSyncDTO } from "@/lib/sync-beacon";
import { groupRatePlans, type RoomTypeRatesDTO } from "@/lib/rate-plans";

export type BoardRoomDTO = { id: string; number: string; typeName: string; inService: boolean; dirty: boolean; toFix: string | null };
export type BoardStayDTO = {
  id: string;
  roomId: string;
  checkIn: string;
  checkOut: string;
  status: BoardStatus;
  guestName: string;
};

export type MutationResult<T = undefined> = { ok: true; data: T } | { ok: false; error: HotelErrorKey };

function fail(message: string | undefined): { ok: false; error: HotelErrorKey } {
  return { ok: false, error: hotelErrorKey(message) };
}

/** Rooms in board order. RLS limits them to the caller's hotel. */
export const listRooms = cache(async (): Promise<BoardRoomDTO[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ht_rooms")
    .select("id, number, in_service, housekeeping, notes, ht_room_types(name)")
    .order("number");
  if (error) throw new Error("rooms_unavailable");
  return (data ?? []).map((r) => ({
    id: r.id,
    number: r.number,
    typeName: r.ht_room_types?.name ?? "",
    inService: r.in_service,
    dirty: r.housekeeping === "dirty",
    toFix: r.notes?.trim() || null,
  }));
});

/** Every room with its type, and the types with how many people they sleep: what the free-rooms page offers from. */
export async function listOfferRooms(): Promise<{ types: RoomTypeDTO[]; rooms: { id: string; number: string; typeId: string; inService: boolean }[] }> {
  const supabase = await createClient();
  const [types, { data, error }] = await Promise.all([listRoomTypes(), supabase.from("ht_rooms").select("id, number, in_service, room_type_id")]);
  if (error) throw new Error("rooms_unavailable");
  return { types, rooms: (data ?? []).map((r) => ({ id: r.id, number: r.number, typeId: r.room_type_id, inService: r.in_service })) };
}

/** Stays touching [from, from + days), plus tonight's stays for the summary. */
export async function listBoardStays(from: string, days: number, today: string): Promise<BoardStayDTO[]> {
  const end = addDays(from, days);
  const rangeStart = from < today ? from : today;
  const rangeEnd = end > addDays(today, 1) ? end : addDays(today, 1);
  const supabase = await createClient();
  const { rows } = await readPages(
    (from, to) =>
      supabase
        .from("ht_stays")
        .select("id, room_id, check_in, check_out, status, customers(name)")
        .in("status", ["reserved", "in_house", "checked_out"])
        .lt("check_in", rangeEnd)
        // Whoever leaves on the first day is on the lists of that day; a guest who should have left long ago is still here.
        .or(`check_out.gte.${rangeStart},status.eq.in_house`)
        .order("check_in")
        .order("id")
        .range(from, to),
    10_000,
  );
  return rows.map((s) => ({
    id: s.id,
    roomId: s.room_id,
    checkIn: s.check_in,
    checkOut: s.check_out,
    status: s.status as BoardStatus,
    guestName: s.customers?.name ?? "",
  }));
}

export type NewStayRateDTO = { roomId: string; typeId: string; rate: number | null };

/** Default nightly rate for each room, shown on the new-stay form. */
export async function listRoomRates(): Promise<NewStayRateDTO[]> {
  const supabase = await createClient();
  const [{ data: rooms, error: e1 }, { data: plans, error: e2 }] = await Promise.all([
    supabase.from("ht_rooms").select("id, room_type_id"),
    supabase.from("ht_rate_plans").select("room_type_id, nightly_rate").eq("is_default", true).eq("active", true),
  ]);
  if (e1 || e2) throw new Error("rates_unavailable");
  const byType = new Map((plans ?? []).map((p) => [p.room_type_id, Number(p.nightly_rate)]));
  return (rooms ?? []).map((r) => ({ roomId: r.id, typeId: r.room_type_id, rate: byType.get(r.room_type_id) ?? null }));
}

export type StayDetailDTO = {
  id: string;
  roomId: string;
  roomNumber: string;
  roomTypeName: string;
  guestName: string;
  guestPhone: string | null;
  checkIn: string;
  checkOut: string;
  status: "reserved" | "in_house" | "checked_out" | "cancelled" | "no_show";
  nightlyRate: number;
  adults: number;
  children: number;
  idType: string | null;
  idNumber: string | null;
  nationality: string | null;
  /** Whether an ID photo is stored; the path itself is only handed out by `ht_id_photo_view`. */
  hasIdPhoto: boolean;
  source: string;
  totals: { nights: number; room: number; charges: number; paid: number; balance: number };
  charges: { id: string; kind: string; description: string | null; amount: number; reversible: boolean; createdAt: string }[];
  payments: StayPayment[];
  checkedOutAt: string | null;
  customerId: string;
};

/** Payments of a stay with how they were paid. */
async function readStayPayments(stay: string): Promise<StayPaymentRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ht_stay_payments")
    .select("id, amount, created_at, reverses_id, reason, payments(method, reference)")
    .eq("stay_id", stay)
    .order("created_at");
  if (error) throw new Error("stay_unavailable");
  return data.map((p) => ({
    id: p.id, amount: Number(p.amount), createdAt: p.created_at, method: p.payments?.method ?? null, reference: p.payments?.reference ?? null, reversesId: p.reverses_id, reason: p.reason,
  }));
}

/** Owner and managers: takes back a payment recorded by mistake while the stay is open. */
export async function reversePayment(payment: string, reason: string): Promise<MutationResult> {
  const { error } = await (await createClient()).rpc("ht_reverse_payment", { p_payment: payment, p_reason: reason });
  return error ? fail(error.message) : { ok: true, data: undefined };
}

export async function payStay(input: { stay: string; amount: number; method: PayMethod; reference?: string; clientRef: string }): Promise<MutationResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("ht_pay_stay", { p_stay: input.stay, p_amount: input.amount, p_method: input.method, p_reference: input.reference, p_client_ref: input.clientRef });
  return error ? fail(error.message) : { ok: true, data: undefined };
}

export type SiblingStayDTO = { id: string; roomId: string; roomNumber: string; checkIn: string; checkOut: string; status: string; balance: number };

/** Other rooms the same guest has at the same time: a family or a group on one name. */
export async function listSiblingStays(stay: Pick<StayDetailDTO, "id" | "customerId" | "checkIn" | "checkOut">): Promise<SiblingStayDTO[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ht_stays")
    .select("id, room_id, check_in, check_out, status, ht_rooms(number)")
    .eq("customer_id", stay.customerId)
    .neq("id", stay.id)
    .in("status", ["reserved", "in_house"])
    .lt("check_in", stay.checkOut)
    .gt("check_out", stay.checkIn)
    .order("check_in")
    .order("id")
    // More rooms than one guest or company books at a time: a room missing here is not checked in or paid with the others.
    .limit(200);
  if (error) throw new Error("stay_unavailable");
  return Promise.all(
    data.map(async (s) => {
      const { data: totals, error: failed } = await supabase.rpc("ht_stay_totals", { p_stay: s.id });
      if (failed || !totals?.[0]) throw new Error("stay_unavailable");
      return { id: s.id, roomId: s.room_id, roomNumber: s.ht_rooms?.number ?? "", checkIn: s.check_in, checkOut: s.check_out, status: s.status, balance: Number(totals[0].balance) };
    }),
  );
}

/** For a closed stay: did the guest have another room on the same days? Then the bill for all of them is offered. */
export async function hadOtherRooms(stay: Pick<StayDetailDTO, "id" | "customerId" | "checkIn" | "checkOut">): Promise<boolean> {
  const supabase = await createClient();
  // read-ok: only offers the bill for all rooms.
  const { data } = await supabase
    .from("ht_stays")
    .select("id")
    .eq("customer_id", stay.customerId)
    .neq("id", stay.id)
    .in("status", ["reserved", "in_house", "checked_out"])
    .lt("check_in", stay.checkOut)
    .gt("check_out", stay.checkIn)
    .limit(1);
  return (data ?? []).length > 0;
}

/** The bills of every room this guest has at the same time, this one and closed ones included. */
export async function listRoomBills(stay: Pick<StayDetailDTO, "customerId" | "checkIn" | "checkOut">): Promise<RoomBill[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ht_stays")
    .select("id, check_in, check_out, nightly_rate, ht_rooms(number, ht_room_types(name))")
    .eq("customer_id", stay.customerId)
    .in("status", ["reserved", "in_house", "checked_out"])
    .lt("check_in", stay.checkOut)
    .gt("check_out", stay.checkIn)
    .order("check_in")
    .order("id")
    .limit(200);
  if (error) throw new Error("stay_unavailable");
  return Promise.all(
    data.map(async (s) => {
      const { data: totals, error: failed } = await supabase.rpc("ht_stay_totals", { p_stay: s.id });
      const x = totals?.[0];
      if (failed || !x) throw new Error("stay_unavailable");
      return {
        id: s.id,
        roomNumber: s.ht_rooms?.number ?? "",
        roomTypeName: s.ht_rooms?.ht_room_types?.name ?? "",
        checkIn: s.check_in,
        checkOut: s.check_out,
        nights: x.nights,
        nightlyRate: Number(s.nightly_rate),
        room: Number(x.room_total),
        charges: Number(x.charges_total),
        paid: Number(x.paid_total),
        balance: Number(x.balance),
      };
    }),
  );
}

export const getStay = cache(async (id: string): Promise<StayDetailDTO | null> => {
  const supabase = await createClient();
  const { data: s, error } = await supabase
    .from("ht_stays")
    .select(
      "id, room_id, customer_id, check_in, check_out, checked_out_at, status, nightly_rate, adults, children, id_type, id_number, nationality, id_photo_path, source, customers(name, phone), ht_rooms(number, ht_room_types(name))",
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("stay_unavailable");
  if (!s) return null;

  const [totals, charges, payments] = await Promise.all([
    supabase.rpc("ht_stay_totals", { p_stay: id }),
    supabase.from("ht_stay_charges").select("id, kind, description, amount, reverses_id, created_at").eq("stay_id", id).order("created_at"),
    readStayPayments(id),
  ]);
  if (totals.error || charges.error) throw new Error("stay_unavailable");
  const t = totals.data?.[0];
  if (!t) return null;

  const reversed = new Set((charges.data ?? []).map((c) => c.reverses_id).filter(Boolean));
  return {
    id: s.id,
    roomId: s.room_id,
    roomNumber: s.ht_rooms?.number ?? "",
    roomTypeName: s.ht_rooms?.ht_room_types?.name ?? "",
    guestName: s.customers?.name ?? "",
    guestPhone: s.customers?.phone ?? null,
    checkIn: s.check_in,
    checkOut: s.check_out,
    status: s.status as StayDetailDTO["status"],
    nightlyRate: Number(s.nightly_rate),
    adults: s.adults,
    children: s.children,
    idType: s.id_type,
    idNumber: s.id_number,
    nationality: s.nationality,
    hasIdPhoto: Boolean(s.id_photo_path),
    source: s.source,
    totals: {
      nights: t.nights,
      room: Number(t.room_total),
      charges: Number(t.charges_total),
      paid: Number(t.paid_total),
      balance: Number(t.balance),
    },
    charges: (charges.data ?? []).map((c) => ({
      id: c.id,
      kind: c.kind,
      description: c.description,
      amount: Number(c.amount),
      reversible: Number(c.amount) > 0 && !c.reverses_id && !reversed.has(c.id),
      createdAt: c.created_at,
    })),
    payments: stayPayments(payments),
    checkedOutAt: s.checked_out_at,
    customerId: s.customer_id,
  };
});

/** What the guest said at check-in for the police register. */
export async function getStayTravel(id: string): Promise<{ comingFrom: string | null; goingTo: string | null; purpose: string | null }> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("ht_stays").select("coming_from, going_to, purpose").eq("id", id).maybeSingle();
  if (error) throw new Error("stay_unavailable");
  return { comingFrom: data?.coming_from ?? null, goingTo: data?.going_to ?? null, purpose: data?.purpose ?? null };
}

export type StayResult = MutationResult<string> | { ok: false; error: "phone_of_other" | "room_in_use"; who: string };

export async function createStay(input: {
  room: string;
  guestName: string;
  guestPhone?: string;
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  nightlyRate?: number;
  ratePlan?: string;
  source: string;
  checkInNow: boolean;
  clientRef: string;
  request?: string;
  /** Another room for a guest already in the book. */
  customer?: string;
}): Promise<StayResult> {
  const supabase = await createClient();
  if (input.checkInNow) {
    const last = (await guestsStillIn([input.room])).get(input.room);
    // The same request again after a lost answer: the guest in the room is this one, and the database gives the stay back.
    if (last && last.clientRef !== input.clientRef) return { ok: false, error: "room_in_use", who: last.guest };
  }
  if (!input.customer && input.guestPhone && input.guestName) {
    // `ht_create_stay` takes whoever has this phone: the bill and the register would name somebody else.
    // read-ok: the check only asks once more; without it the database decides as before.
    const { data: owner } = await supabase.from("customers").select("name").eq("phone", input.guestPhone).order("created_at").limit(1);
    if (owner?.[0] && !sameName(owner[0].name, input.guestName)) return { ok: false, error: "phone_of_other", who: owner[0].name };
  }
  const { data, error } = await supabase.rpc("ht_create_stay", {
    p_room: input.room,
    p_check_in: input.checkIn,
    p_check_out: input.checkOut,
    p_guest_name: input.guestName,
    p_guest_phone: input.guestPhone,
    p_nightly_rate: input.nightlyRate,
    p_rate_plan: input.ratePlan,
    p_adults: input.adults,
    p_children: input.children,
    p_source: input.source,
    p_check_in_now: input.checkInNow,
    p_client_ref: input.clientRef,
    p_request: input.request,
    p_customer: input.customer,
  });
  if (error || !data) return fail(error?.message);
  return { ok: true, data };
}

/** Recent values typed at check-in, so the desk can pick a town or purpose instead of typing it. */
export const getRegisterSuggestions = cache(async (): Promise<RegisterSuggestionsDTO> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ht_stays")
    .select("coming_from, going_to, purpose")
    .not("checked_in_at", "is", null)
    .order("checked_in_at", { ascending: false })
    .limit(80);
  // read-ok: only the values offered while typing.
  if (error) return { comingFrom: [], goingTo: [], purpose: [] };
  return recentDistinct(data ?? []);
});


/** The first later booking of the same room: until then the guest can stay on. */
export async function nextArrivalInRoom(stay: Pick<StayDetailDTO, "id" | "roomId" | "checkOut">): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ht_stays")
    .select("check_in")
    .eq("room_id", stay.roomId)
    .neq("id", stay.id)
    .in("status", ["reserved", "in_house"])
    .gte("check_in", stay.checkOut)
    .order("check_in")
    .limit(1);
  if (error) throw new Error("stays_unavailable");
  return data?.[0]?.check_in ?? null;
}

export type StillIn = { stay: string; guest: string; checkOut: string; /** The request that made the stay. */ clientRef: string | null };

/** Who is still in these rooms, by room. The booking calendar lets the next guest in at noon, whether the last one left or not. */
export async function guestsStillIn(rooms: string[]): Promise<Map<string, StillIn>> {
  if (rooms.length === 0) return new Map();
  const supabase = await createClient();
  const { data, error } = await supabase.from("ht_stays").select("id, room_id, check_out, client_ref, customers(name)").in("room_id", rooms).eq("status", "in_house").limit(200);
  if (error) throw new Error("stays_unavailable");
  return new Map(data.map((s) => [s.room_id, { stay: s.id, guest: s.customers?.name ?? "", checkOut: s.check_out, clientRef: s.client_ref }]));
}

/** The extras charged most often lately, for one-tap buttons. A convenience: when it cannot be read there are no buttons. */
export async function listUsualCharges(): Promise<UsualCharge[]> {
  const supabase = await createClient();
  // read-ok: only suggestions of what is charged often.
  const { data } = await supabase.from("ht_stay_charges").select("id, kind, description, amount, reverses_id").order("created_at", { ascending: false }).limit(400);
  return usualCharges((data ?? []).map((c) => ({ id: c.id, kind: c.kind, description: c.description, amount: Number(c.amount), reversesId: c.reverses_id })));
}

export async function reverseCharge(charge: string): Promise<MutationResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("ht_reverse_charge", { p_charge: charge });
  return error ? fail(error.message) : { ok: true, data: undefined };
}

type PayMethod = "cash" | "telebirr" | "cbe_birr" | "bank" | "other";

export async function checkOutStay(input: { stay: string; amount: number; method: PayMethod; reference?: string; leaveBalance: boolean }): Promise<MutationResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("ht_check_out", {
    p_stay: input.stay,
    p_amount: input.amount,
    p_method: input.method,
    p_reference: input.reference,
    p_leave_balance: input.leaveBalance,
  });
  return error ? fail(error.message) : { ok: true, data: undefined };
}

export async function cancelStay(stay: string, noShow: boolean): Promise<MutationResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("ht_cancel_stay", { p_stay: stay, p_no_show: noShow });
  return error ? fail(error.message) : { ok: true, data: undefined };
}

export async function loadDemoData(): Promise<MutationResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("ht_load_demo_data");
  return error ? fail(error.message) : { ok: true, data: undefined };
}

export type RoomTypeDTO = { id: string; name: string; description: string | null; capacity: number; rate: number | null };

export const listRoomTypes = cache(async (): Promise<RoomTypeDTO[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ht_room_types")
    .select("id, name, description, capacity, sort_order, ht_rate_plans(nightly_rate, is_default, active)")
    .order("sort_order")
    .order("name");
  if (error) throw new Error("types_unavailable");
  return (data ?? []).map((t) => {
    const plan = t.ht_rate_plans.find((p) => p.is_default && p.active);
    return { id: t.id, name: t.name, description: t.description, capacity: t.capacity, rate: plan ? Number(plan.nightly_rate) : null };
  });
});

export async function addRoomType(input: { name: string; capacity: number; rate: number }): Promise<MutationResult> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ht_room_types")
    .insert({ name: input.name, capacity: input.capacity })
    .select("id")
    .single();
  if (error || !data) return fail(error?.message);
  const { error: planError } = await supabase
    .from("ht_rate_plans")
    .insert({ room_type_id: data.id, name: "Standard", nightly_rate: input.rate, is_default: true });
  if (planError) {
    await supabase.from("ht_room_types").delete().eq("id", data.id);
    return fail(planError.message);
  }
  return { ok: true, data: undefined };
}

export async function setDefaultRate(roomType: string, rate: number): Promise<MutationResult> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ht_rate_plans")
    .update({ nightly_rate: rate })
    .eq("room_type_id", roomType)
    .eq("is_default", true)
    .select("id");
  if (error) return fail(error.message);
  if (data?.length) return { ok: true, data: undefined };
  const { error: insertError } = await supabase
    .from("ht_rate_plans")
    .insert({ room_type_id: roomType, name: "Standard", nightly_rate: rate, is_default: true });
  return insertError ? fail(insertError.message) : { ok: true, data: undefined };
}

/** Every rate of every room type, for the rates screen and the new-stay form. */
export const listRatePlans = cache(async (): Promise<RoomTypeRatesDTO[]> => {
  const supabase = await createClient();
  const [{ data: types, error: e1 }, { data: plans, error: e2 }] = await Promise.all([
    supabase.from("ht_room_types").select("id, name").order("sort_order").order("name"),
    supabase.from("ht_rate_plans").select("id, room_type_id, name, nightly_rate, is_default, active, season_from, season_to"),
  ]);
  if (e1 || e2) throw new Error("rates_unavailable");
  return groupRatePlans(types ?? [], plans ?? []);
});

/**
 * A named extra rate ("Holiday season", "Company") next to the room type's usual one. With season
 * dates it is used by itself for stays arriving on those nights (checked again by the table).
 */
export async function addRatePlan(input: {
  roomType: string;
  name: string;
  rate: number;
  seasonFrom: string | null;
  seasonTo: string | null;
}): Promise<MutationResult> {
  const supabase = await createClient();
  const { error } = await supabase.from("ht_rate_plans").insert({
    room_type_id: input.roomType,
    name: input.name,
    nightly_rate: input.rate,
    is_default: false,
    season_from: input.seasonFrom,
    season_to: input.seasonTo,
  });
  if (error?.code === "23505") return { ok: false, error: "plan_exists" };
  if (error?.code === "23514") return { ok: false, error: "bad_dates" };
  return error ? fail(error.message) : { ok: true, data: undefined };
}

/** Sets or clears the season dates of an extra rate. The usual rate never has dates. */
export async function setRatePlanSeason(plan: string, from: string | null, to: string | null): Promise<MutationResult> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ht_rate_plans")
    .update({ season_from: from, season_to: to })
    .eq("id", plan)
    .eq("is_default", false)
    .select("id");
  if (error?.code === "23514") return { ok: false, error: "bad_dates" };
  if (error) return fail(error.message);
  return data?.length ? { ok: true, data: undefined } : { ok: false, error: "seasonal_not_usual" };
}

export async function setRatePlanPrice(plan: string, rate: number): Promise<MutationResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("ht_rate_plans").update({ nightly_rate: rate }).eq("id", plan).select("id");
  if (error) return fail(error.message);
  return data?.length ? { ok: true, data: undefined } : { ok: false, error: "rate_not_found" };
}

/** Switches a rate off or back on. The usual rate stays on: make another one usual first. */
export async function setRatePlanActive(plan: string, active: boolean): Promise<MutationResult> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ht_rate_plans")
    .update({ active })
    .eq("id", plan)
    .eq("is_default", false)
    .select("id");
  if (error) return fail(error.message);
  return data?.length ? { ok: true, data: undefined } : { ok: false, error: "default_inactive" };
}

/**
 * Makes a rate the one every booking and the website use for its room type, e.g. the holiday
 * season rate during Timket. Only one usual rate per room type is allowed (unique index), so the
 * old one is cleared first and put back if the switch fails.
 */
export async function makeRatePlanDefault(plan: string): Promise<MutationResult> {
  const supabase = await createClient();
  const { data: target, error } = await supabase
    .from("ht_rate_plans")
    .select("id, room_type_id, is_default, season_from")
    .eq("id", plan)
    .maybeSingle();
  if (error) return fail(error.message);
  if (!target) return { ok: false, error: "rate_not_found" };
  if (target.is_default) return { ok: true, data: undefined };
  if (target.season_from) return { ok: false, error: "seasonal_not_usual" };
  const { data: previous, error: clearError } = await supabase
    .from("ht_rate_plans")
    .update({ is_default: false })
    .eq("room_type_id", target.room_type_id)
    .eq("is_default", true)
    .select("id");
  if (clearError) return fail(clearError.message);
  const { error: setError } = await supabase.from("ht_rate_plans").update({ is_default: true, active: true }).eq("id", plan);
  if (setError) {
    const ids = (previous ?? []).map((p) => p.id);
    if (ids.length) await supabase.from("ht_rate_plans").update({ is_default: true }).in("id", ids);
    return fail(setError.message);
  }
  return { ok: true, data: undefined };
}

/** Adds the rooms that are not there yet; when all are, nothing is written. */
export async function addRooms(input: { numbers: string[]; roomType: string; floor?: string }): Promise<MutationResult> {
  const supabase = await createClient();
  const { data: there, error: failed } = await supabase.from("ht_rooms").select("number").in("number", input.numbers);
  if (failed) return fail(failed.message);
  const known = new Set(there.map((r) => r.number));
  const fresh = input.numbers.filter((n) => !known.has(n));
  if (fresh.length === 0) return { ok: false, error: "room_exists" };
  const { error } = await supabase.from("ht_rooms").insert(fresh.map((number) => ({ number, room_type_id: input.roomType, floor: input.floor })));
  if (error?.code === "23505") return { ok: false, error: "room_exists" };
  return error ? fail(error.message) : { ok: true, data: undefined };
}

export type RoomSettingDTO = { id: string; number: string; floor: string | null; typeId: string; typeName: string; inService: boolean };

/** Rooms as the settings show them, 9 before 10. */
export async function listRoomSettings(): Promise<RoomSettingDTO[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("ht_rooms").select("id, number, floor, in_service, room_type_id, ht_room_types(name)").order("number");
  if (error) throw new Error("rooms_unavailable");
  return data
    .map((r) => ({ id: r.id, number: r.number, floor: r.floor, typeId: r.room_type_id, typeName: r.ht_room_types?.name ?? "", inService: r.in_service }))
    .sort((a, b) => a.number.localeCompare(b.number, "en", { numeric: true }));
}

/** A change nobody is allowed to make touches no row and gives no error, so the row is asked back. */
export async function editRoom(input: { room: string; number: string; roomType: string; floor: string }): Promise<MutationResult> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ht_rooms")
    .update({ number: input.number, room_type_id: input.roomType, floor: input.floor || null })
    .eq("id", input.room)
    .select("id");
  if (error?.code === "23505") return { ok: false, error: "room_exists" };
  if (error) return fail(error.message);
  return data.length === 1 ? { ok: true, data: undefined } : { ok: false, error: "not_allowed" };
}

export async function editRoomType(input: { roomType: string; name: string; capacity: number; description: string }): Promise<MutationResult> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ht_room_types")
    .update({ name: input.name, capacity: input.capacity, description: input.description || null })
    .eq("id", input.roomType)
    .select("id");
  if (error?.code === "23505") return { ok: false, error: "type_exists" };
  if (error) return fail(error.message);
  return data.length === 1 ? { ok: true, data: undefined } : { ok: false, error: "not_allowed" };
}

/** What has to be repaired in a room; empty when it is done. */
export async function setRoomToFix(input: { room: string; toFix: string; inService: boolean }): Promise<MutationResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("ht_rooms").update({ notes: input.toFix || null, in_service: input.inService }).eq("id", input.room).select("id");
  if (error) return fail(error.message);
  return data.length === 1 ? { ok: true, data: undefined } : { ok: false, error: "not_allowed" };
}

export async function setRoomInService(room: string, inService: boolean): Promise<MutationResult> {
  const supabase = await createClient();
  const { error } = await supabase.from("ht_rooms").update({ in_service: inService }).eq("id", room);
  return error ? fail(error.message) : { ok: true, data: undefined };
}

export type GuestRowDTO = { id: string; name: string; phone: string | null; balance: number };

const GUESTS_SHOWN = 100;

/** Guests by name, the first hundred unless `all`; `owing` gives those who owe instead, the biggest first, never cut. */
export async function searchGuests(q: string, { owing = false, all = false } = {}): Promise<{ guests: GuestRowDTO[]; more: boolean }> {
  const supabase = await createClient();
  // Commas and parentheses separate PostgREST filters, so they never reach the or() string.
  const term = q.replace(/[,()*%\\:"]/g, " ").trim();
  const { rows, capped } = await readPages((from, to) => {
    let query = supabase.from("customer_balances").select("customer_id, name, phone, balance");
    if (term) query = query.or(`name.ilike.*${term}*,phone.ilike.*${phoneSearch(term) ?? term}*`);
    if (owing) query = query.gt("balance", 0).order("balance", { ascending: false });
    return query.order("name").order("customer_id").range(from, to);
  }, owing || all ? 20_000 : GUESTS_SHOWN);
  return {
    guests: rows.flatMap((g) => (g.customer_id ? [{ id: g.customer_id, name: g.name ?? "", phone: g.phone, balance: Number(g.balance ?? 0) }] : [])),
    more: capped,
  };
}

/** The five best fits for what reception is typing, with the last time they came. A help, so a failed read finds nobody. */
export async function findGuests(q: string): Promise<(GuestRowDTO & { lastStay: string | null })[]> {
  const supabase = await createClient();
  const term = q.replace(/[*%_\\]/g, " ").trim();
  if (term.length < 3) return [];
  // Phones are kept as 09..., so what comes after +251 or the first zero is what they share.
  const digits = term.replace(/\D/g, "").replace(/^(251|0)/, "");
  const [column, pattern] = digits.length >= 5 ? (["phone", `%${digits}%`] as const) : (["name", `%${term}%`] as const);
  // read-ok: a help while typing; the guest can always be written in.
  const { data } = await supabase.from("customer_balances").select("customer_id, name, phone, balance").ilike(column, pattern).order("name").order("customer_id").limit(5);
  const guests = (data ?? []).flatMap((g) => (g.customer_id ? [{ id: g.customer_id, name: g.name ?? "", phone: g.phone, balance: Number(g.balance ?? 0) }] : []));
  if (guests.length === 0) return [];
  // read-ok: only the last time beside the name.
  const { data: stays } = await supabase
    .from("ht_stays")
    .select("customer_id, check_in")
    .in("customer_id", guests.map((g) => g.id))
    .in("status", ["in_house", "checked_out"])
    .order("check_in", { ascending: false })
    .limit(200);
  return guests.map((g) => ({ ...g, lastStay: stays?.find((s) => s.customer_id === g.id)?.check_in ?? null }));
}

/** How many guests owe the hotel and how much together. */
export async function getOwedTotal(): Promise<{ guests: number; amount: number }> {
  const supabase = await createClient();
  const { rows } = await readPages((from, to) => supabase.from("customer_balances").select("customer_id, balance").gt("balance", 0).order("customer_id").range(from, to), 20_000);
  return { guests: rows.length, amount: rows.reduce((n, r) => n + Math.round(Number(r.balance ?? 0) * 100), 0) / 100 };
}

export async function updateGuest(input: { customer: string; name: string; phone?: string }): Promise<MutationResult> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("customers")
    .update({ name: input.name, phone: input.phone ?? null })
    .eq("id", input.customer)
    .select("id");
  if (error) return fail(error.message);
  // Row-level security answers "no rows" for a guest of another hotel or a role that may not edit.
  return data.length ? { ok: true, data: undefined } : { ok: false, error: "not_allowed" };
}

export type GuestDetailDTO = GuestRowDTO & {
  stays: { id: string; roomNumber: string; checkIn: string; checkOut: string; status: StayDetailDTO["status"]; idType: string | null; idNumber: string | null; hasIdPhoto: boolean }[];
};

export async function getGuest(id: string): Promise<GuestDetailDTO | null> {
  const supabase = await createClient();
  const [guest, stays] = await Promise.all([
    supabase.from("customer_balances").select("customer_id, name, phone, balance").eq("customer_id", id).maybeSingle(),
    // A company that sends its people here has far more stays than one page.
    readPages(
      (from, to) =>
        supabase
          .from("ht_stays")
          .select("id, check_in, check_out, status, id_type, id_number, id_photo_path, ht_rooms(number)")
          .eq("customer_id", id)
          .order("check_in", { ascending: false })
          .order("id")
          .range(from, to),
      20_000,
    ),
  ]);
  if (guest.error) throw new Error("guest_unavailable");
  if (!guest.data?.customer_id) return null;
  return {
    id: guest.data.customer_id,
    name: guest.data.name ?? "",
    phone: guest.data.phone,
    balance: Number(guest.data.balance ?? 0),
    stays: stays.rows.map((s) => ({
      id: s.id,
      roomNumber: s.ht_rooms?.number ?? "",
      checkIn: s.check_in,
      checkOut: s.check_out,
      status: s.status as StayDetailDTO["status"],
      idType: s.id_type,
      idNumber: s.id_number,
      hasIdPhoto: Boolean(s.id_photo_path),
    })),
  };
}

export type ReportDayDTO = { day: string; rooms: number; occupied: number; arrivals: number; departures: number; income: number };

export async function dailyReport(from: string, to: string): Promise<ReportDayDTO[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("ht_daily_report", { p_from: from, p_to: to });
  if (error) throw new Error("report_unavailable");
  const { rows } = await readPages(
    (a, b) => supabase.from("ht_stays").select("id, check_in, check_out, status").eq("status", "in_house").lte("check_out", to).order("id").range(a, b),
    10_000,
  );
  return addOverdueNights(
    (data ?? []).map((d) => ({ ...d, income: Number(d.income) })),
    rows.map((s) => ({ checkIn: s.check_in, checkOut: s.check_out, status: s.status })),
    addisToday(),
  );
}

export type RequestDTO = {
  id: string;
  guestName: string;
  phone: string;
  checkIn: string;
  checkOut: string;
  roomTypeName: string | null;
  adults: number;
  message: string | null;
  createdAt: string;
};

export const listNewRequests = cache(async (): Promise<RequestDTO[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ht_booking_requests")
    .select("id, guest_name, phone, check_in, check_out, adults, message, created_at, ht_room_types(name)")
    .eq("status", "new")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error("requests_unavailable");
  return (data ?? []).map((r) => ({
    id: r.id,
    guestName: r.guest_name,
    phone: r.phone,
    checkIn: r.check_in,
    checkOut: r.check_out,
    roomTypeName: r.ht_room_types?.name ?? null,
    adults: r.adults,
    message: r.message,
    createdAt: r.created_at,
  }));
});

export async function getRequest(id: string): Promise<RequestDTO | null> {
  return (await listNewRequests()).find((r) => r.id === id) ?? null;
}

export async function declineRequest(id: string): Promise<MutationResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("ht_decline_request", { p_request: id });
  return error ? fail(error.message) : { ok: true, data: undefined };
}

export type SiteSettingsDTO = {
  slug: string;
  displayName: string;
  headline: string | null;
  about: string | null;
  address: string | null;
  phone: string | null;
  receptionTelegram: string | null;
  published: boolean;
};

export async function getSiteSettings(): Promise<SiteSettingsDTO | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ht_sites")
    .select("slug, display_name, headline, about, address, phone, reception_telegram, published")
    .maybeSingle();
  if (error) throw new Error("site_unavailable");
  if (!data) return null;
  return {
    slug: data.slug,
    displayName: data.display_name,
    headline: data.headline,
    about: data.about,
    address: data.address,
    phone: data.phone,
    receptionTelegram: data.reception_telegram,
    published: data.published,
  };
}

export async function saveSiteSettings(
  tenantId: string,
  input: { slug: string; displayName: string; headline?: string; about?: string; address?: string; phone?: string; receptionTelegram?: string; published: boolean },
): Promise<MutationResult> {
  const supabase = await createClient();
  const { error } = await supabase.from("ht_sites").upsert(
    {
      tenant_id: tenantId,
      slug: input.slug,
      display_name: input.displayName,
      headline: input.headline ?? null,
      about: input.about ?? null,
      address: input.address ?? null,
      phone: input.phone ?? null,
      reception_telegram: input.receptionTelegram ?? null,
      published: input.published,
    },
    { onConflict: "tenant_id" },
  );
  if (error?.code === "23505") return { ok: false, error: "slug_taken" };
  return error ? fail(error.message) : { ok: true, data: undefined };
}

export type NightAuditDTO = { id: string; closedAt: string; report: NightReport };

/** What closing the hotel day now would record, for the open business date. */
export async function nightAuditPreview(): Promise<NightReport> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("ht_night_audit_preview");
  const report = error ? null : parseNightReport(data);
  if (!report) throw new Error("night_audit_unavailable");
  return report;
}

/** Closes the open business date; returns the stored audit's id. */
export async function closeNight(): Promise<MutationResult<string>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("ht_close_night");
  if (error || !data) return fail(error?.message);
  return { ok: true, data };
}

export async function getNightAudit(id: string): Promise<NightAuditDTO | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("ht_night_audits").select("id, closed_at, report").eq("id", id).maybeSingle();
  if (error) throw new Error("night_audit_unavailable");
  const report = data ? parseNightReport(data.report) : null;
  return data && report ? { id: data.id, closedAt: data.closed_at, report } : null;
}

/** The latest closed nights, newest first. */
export async function listNightAudits(limit = 7): Promise<NightAuditDTO[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ht_night_audits")
    .select("id, closed_at, report")
    .order("business_date", { ascending: false })
    .limit(limit);
  if (error) throw new Error("night_audit_unavailable");
  return (data ?? []).flatMap((a) => {
    const report = parseNightReport(a.report);
    return report ? [{ id: a.id, closedAt: a.closed_at, report }] : [];
  });
}

export type RegisterRowDTO = {
  stayId: string;
  room: string;
  guest: string;
  nationality: string | null;
  idType: string | null;
  idNumber: string | null;
  comingFrom: string | null;
  goingTo: string | null;
  purpose: string | null;
  checkedInAt: string;
  expectedDeparture: string;
};

/** Guests in the hotel on the night of `day` (Addis date), in ledger order. */
export const getRegisterRows = cache(async (day: string): Promise<RegisterRowDTO[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("ht_register_rows", { p_date: day });
  if (error) throw new Error("register_unavailable");
  return (data ?? []).map((r) => ({
    stayId: r.stay_id,
    room: r.room_number,
    guest: r.guest_name,
    nationality: r.nationality,
    idType: r.id_type,
    idNumber: r.id_number,
    comingFrom: r.coming_from,
    goingTo: r.going_to,
    purpose: r.purpose,
    checkedInAt: r.checked_in_at,
    expectedDeparture: r.expected_departure,
  }));
});

/**
 * Breakfast list for the kitchen on the morning of `morning` (Addis date): who slept in
 * the hotel the night before. The query is wide (in the house, or left since the evening
 * before); `breakfastList` decides exactly.
 */
export const getBreakfastList = cache(async (morning: string): Promise<BreakfastList> => {
  const supabase = await createClient();
  // Midnight in Addis is 21:00 UTC the day before; take one more day of margin.
  const leftSince = `${addDays(morning, -2)}T21:00:00Z`;
  const { data, error } = await supabase
    .from("ht_stays")
    .select("check_in, check_out, status, adults, children, checked_out_at, customers(name), ht_rooms(number)")
    .in("status", ["in_house", "checked_out"])
    .lt("check_in", morning)
    .or(`status.eq.in_house,checked_out_at.gte.${leftSince}`)
    .limit(1000);
  if (error) throw new Error("stays_unavailable");
  return breakfastList(
    (data ?? []).map((s) => ({
      room: s.ht_rooms?.number ?? "",
      guest: s.customers?.name ?? "",
      adults: s.adults,
      children: s.children,
      status: s.status,
      checkIn: s.check_in,
      checkOut: s.check_out,
      checkedOutAt: s.checked_out_at,
    })),
    morning,
  );
});

/** Stays (not cancelled or no-show) with a night in [from, to), read in pages: the API returns at most 1000 rows. */
async function listStaysBetween(from: string, to: string): Promise<ForecastStay[]> {
  const supabase = await createClient();
  const PAGE = 1000;
  const stays: ForecastStay[] = [];
  for (let page = 0; page < 20; page++) {
    const { data, error } = await supabase
      .from("ht_stays")
      .select("id, check_in, check_out, status")
      .in("status", ["reserved", "in_house", "checked_out"])
      .lt("check_in", to)
      .or(`check_out.gt.${from},status.eq.in_house`)
      .order("id")
      .range(page * PAGE, page * PAGE + PAGE - 1);
    if (error) throw new Error("stays_unavailable");
    for (const s of data ?? []) stays.push(stillHere({ checkIn: s.check_in, checkOut: s.check_out, status: s.status }, addisToday()));
    if ((data ?? []).length < PAGE) break;
  }
  return stays;
}

/** Guests who slept in the hotel between two days (both included), with what their room cost. */
export async function listEarningStays(from: string, to: string): Promise<EarningStay[]> {
  const supabase = await createClient();
  const { rows } = await readPages(
    (first, last) =>
      supabase
        .from("ht_stays")
        .select("id, check_in, check_out, status, nightly_rate, final_room_total, source, ht_rooms(room_type_id)")
        .in("status", ["in_house", "checked_out"])
        .lte("check_in", to)
        .or(`check_out.gt.${from},status.eq.in_house`)
        .order("id")
        .range(first, last),
    20_000,
  );
  return rows.map((s) => ({
    roomTypeId: s.ht_rooms?.room_type_id ?? "",
    source: s.source,
    checkIn: s.check_in,
    checkOut: stillHere({ checkOut: s.check_out, status: s.status }, addisToday()).checkOut,
    nightlyRate: Number(s.nightly_rate),
    finalRoomTotal: s.final_room_total === null || s.final_room_total === undefined ? null : Number(s.final_room_total),
  }));
}

/** Occupancy forecast for the next `weeks` weeks, from the same weeks a year ago up to the end of the forecast. */
export async function getOccupancyForecast(today: string, weeks = 12): Promise<OccupancyForecast> {
  const [stays, rooms] = await Promise.all([
    listStaysBetween(yearAgo(addDays(today, -60)), addDays(today, 7 * weeks)),
    listRooms(),
  ]);
  return occupancyForecast({ stays, rooms: rooms.filter((r) => r.inService).length, today, weeks });
}

/** Night-by-night occupancy of one Ethiopian year (rooms in service today). */
export async function getHeatYear(year: number, today: string): Promise<HeatYear> {
  const { from, to } = ethiopianYearRange(year);
  const [stays, rooms] = await Promise.all([listStaysBetween(from, to), listRooms()]);
  return heatYear({ stays, rooms: rooms.filter((r) => r.inService).length, year, today });
}

export async function logRegisterPrint(day: string): Promise<MutationResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("ht_log_register_print", { p_date: day });
  return error ? fail(error.message) : { ok: true, data: undefined };
}

/**
 * A guest's or company's credit statement: every debt and repayment, oldest first, with the running balance. The lines in
 * `without` are left out: a payment written down by mistake and the line that takes it back, on what the guest is given.
 */
export async function getStatement(customerId: string, without?: (line: string) => boolean): Promise<{ lines: StatementLineDTO[]; balance: number }> {
  const supabase = await createClient();
  const { rows } = await readPages(
    (from, to) =>
      supabase
        .from("credit_ledger")
        .select("id, type, amount, created_at, ref_table, ref_id")
        .eq("customer_id", customerId)
        .order("created_at", { ascending: true })
        .order("id")
        .range(from, to),
    20_000,
  );
  return statementLines(without ? rows.filter((r) => !without(r.id)) : rows);
}

/** Records a payment against what a guest owes on credit (core record_repayment), never more than the balance. */
export async function recordRepayment(input: {
  customer: string;
  amount: number;
  method: "cash" | "telebirr" | "cbe_birr" | "bank" | "other";
  reference?: string;
  clientRef: string;
}): Promise<MutationResult> {
  const { balance } = await getStatement(input.customer);
  const supabase = await createClient();
  if (input.amount > balance) {
    // Sent again because the first answer was lost: it is written down already, and that is why less is owed now.
    const { data: sent, error } = await supabase.from("payments").select("id").eq("client_ref", input.clientRef).limit(1);
    if (error) return fail(error.message);
    return sent.length ? { ok: true, data: undefined } : { ok: false, error: "overpayment" };
  }
  const { error } = await supabase.rpc("record_repayment", {
    p_customer: input.customer,
    p_amount: input.amount,
    p_method: input.method,
    p_reference: input.reference,
    p_client_ref: input.clientRef,
  });
  return error ? fail(error.message) : { ok: true, data: undefined };
}

/** What an import must not add again: the phones of this hotel's guests, and the names of those without one. */
export async function listKnownGuests(): Promise<{ phones: string[]; namesWithoutPhone: string[] }> {
  const supabase = await createClient();
  const { rows } = await readPages((from, to) => supabase.from("customers").select("name, phone").order("id").range(from, to), 100_000);
  return { phones: rows.flatMap((r) => (r.phone ? [r.phone] : [])), namesWithoutPhone: rows.flatMap((r) => (r.phone ? [] : [r.name])) };
}

/** Adds many guests in one insert; all or nothing. Returns how many were added, or null on error. */
export async function addGuests(rows: { name: string; phone: string | null; creditLimit: number | null }[]): Promise<number | null> {
  if (rows.length === 0) return 0;
  const supabase = await createClient();
  const { error, count } = await supabase
    .from("customers")
    .insert(
      rows.map((r) => ({ name: r.name, phone: r.phone, credit_limit: r.creditLimit })),
      { count: "exact" },
    );
  return error ? null : (count ?? rows.length);
}

/**
 * Payments and charges still waiting on reception phones, or refused by the server.
 * The view only returns rows to owners and managers; staff get null without a query.
 */
export async function getPendingSync(role: string): Promise<PendingSyncDTO | null> {
  if (role !== "owner" && role !== "manager") return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ht_pending_sync")
    .select("pending_sync, dead_sync, devices, oldest_pending_at")
    .maybeSingle();
  if (error) return null;
  return pendingSyncNotice(data, Date.now());
}
