import { describe, expect, it } from "vitest";
import en from "../../messages/en.json";
import { tenantExportSheets, type TenantExportInput } from "./tenant-export";
import { buildXlsx } from "./xlsx";

const table = (rows: Record<string, unknown>[], truncated = false) => ({ rows, truncated });

/** Looks keys up in the English messages, with {cap}-style values, like next-intl does. */
function t(key: string, values?: Record<string, string | number>): string {
  const found = key.split(".").reduce<unknown>((node, part) => (node as Record<string, unknown>)?.[part], en.export);
  if (typeof found !== "string") throw new Error(`missing export.${key}`);
  return found.replace(/\{(\w+)\}/g, (_, k) => String(values?.[k] ?? ""));
}

const from = (group: Record<string, string>) => (code: string) => group[code] ?? code;
const labels = {
  stayStatus: from(en.stay.statuses),
  method: from(en.stay.methods),
  kind: from(en.stay.kinds),
  source: from(en.stay.sources),
  idType: from(en.stay.idTypes),
};

const data: TenantExportInput = {
  tenantName: "Lake View Guesthouse",
  stays: table([
    {
      id: "s1", room_id: "r1", customer_id: "c1", rate_plan_id: "rp1", status: "checked_out", source: "website", check_in: "2026-11-03",
      check_out: "2026-11-05", checked_in_at: "2026-11-03T11:00:00Z", checked_out_at: "2026-11-05T06:30:00Z", adults: 2, children: 0,
      nightly_rate: "900.00", final_room_total: 1800, final_charges_total: 150, final_paid_total: 1950, final_balance: 0, id_type: "kebele",
      id_number: "AB-1234", nationality: "Ethiopian", coming_from: "Hawassa", going_to: "Addis Ababa", purpose: "Business", notes: null,
      created_by: "u1", created_at: "2026-11-02T09:00:00Z", client_ref: null,
    },
  ]),
  charges: table([
    { id: "ch1", stay_id: "s1", kind: "food", description: "Dinner", amount: 200, reverses_id: null, created_by: "u1", created_at: "2026-11-03T18:00:00Z", client_ref: "q1" },
    { id: "ch2", stay_id: "s1", kind: "food", description: "Dinner", amount: -50, reverses_id: "ch1", created_by: "u2", created_at: "2026-11-03T18:05:00Z", client_ref: null },
  ]),
  stayPayments: table([{ id: "sp1", stay_id: "s1", payment_id: "pay1", amount: 1950, created_at: "2026-11-05T06:20:00Z", client_ref: "q2" }]),
  requests: table([
    {
      id: "br1", created_at: "2026-11-01T15:00:00Z", guest_name: "Meron A.", phone: "0911223344", room_type_id: "t1", check_in: "2026-11-03",
      check_out: "2026-11-05", adults: 2, message: "=HYPERLINK(\"x\")", status: "confirmed", handled_by: "u2", stay_id: "s1",
    },
  ], true),
  nightAudits: table([{ id: "na1", business_date: "2026-11-03", closed_at: "2026-11-03T21:00:00Z", closed_by: "u2" }]),
  rooms: table([{ id: "r1", number: "101", floor: "1", room_type_id: "t1", housekeeping: "dirty", in_service: true, notes: null, created_at: "2026-11-01T08:00:00Z" }]),
  roomTypes: table([{ id: "t1", name: "Double", description: null, capacity: 2, sort_order: 1, created_at: "2026-11-01T08:00:00Z" }]),
  ratePlans: table([{ id: "rp1", name: "Standard", room_type_id: "t1", nightly_rate: "900", is_default: true, active: false, created_at: "2026-11-01T08:00:00Z" }]),
  customers: table([
    { id: "c1", name: "Tola B.", phone: "0911000000", credit_limit: 0, notes: null, created_at: "2026-11-02T09:00:00Z" },
    { id: "c2", name: "Sara K.", phone: null, credit_limit: 5000, notes: null, created_at: "2026-11-02T10:00:00Z" },
  ]),
  balances: table([{ customer_id: "c2", balance: 300.456 }]),
  payments: table([
    { id: "pay1", created_at: "2026-11-05T06:20:00Z", customer_id: "c1", amount: 1950, method: "telebirr", reference: null, ref_table: "ht_stays", ref_id: "s1", user_id: "u2" },
  ]),
  ledger: table([]),
  repaymentVoids: table([{ id: "v1", payment_id: "pay9", customer_id: "c2", amount: "300", reason: "typed twice", created_by_name: "Hana M.", created_at: "2026-11-06T06:20:00Z" }]),
  stayChanges: table([
    { id: "sc1", stay_id: "s1", changed_at: "2026-11-03T12:00:00Z", changed_by: "u2", old_check_in: "2026-11-03", new_check_in: "2026-11-03", old_check_out: "2026-11-04", new_check_out: "2026-11-05", old_room_id: "r1", new_room_id: "r1", old_rate: 950, new_rate: 900 },
  ]),
  stayReopens: table([
    { id: "ro1", stay_id: "s1", reason: "wrong room", checked_out_at: "2026-11-04T06:00:00Z", room_total: 900, charges_total: 0, paid_total: 900, balance: 0, created_by_name: "Hana M.", created_at: "2026-11-04T06:05:00Z" },
  ]),
  deposits: table([
    { id: "d1", stay_id: "s1", ref_code: "DEP-ABC123", amount: 900, status: "paid", pay_txn_ref: "CK12", payment_id: "pay1", created_by: "u1", created_at: "2026-11-02T09:05:00Z", decided_at: "2026-11-02T10:00:00Z", decided_by: "u2" },
  ]),
  waitlist: table([{ id: "wl1", guest_name: "Meron", guest_phone: "0911000009", check_in: "2026-12-10", check_out: "2026-12-12", room_type_id: null, adults: 2, note: null, closed_as: null, closed_at: null, closed_by: null, created_by: "u1", created_at: "2026-11-06T08:00:00Z" }]),
  lostFound: table([
    { id: "lf1", stay_id: null, found_on: "2026-11-05", found_by: "u1", place: "Room 101", description: "Phone charger", status: "held", closed_at: null, closed_by: null, close_note: null, created_at: "2026-11-05T08:00:00Z" },
  ]),
  staff: table([
    { user_id: "u1", full_name: "Hana M." },
    { user_id: "u2", full_name: "Abebe D." },
  ]),
};

const sheets = tenantExportSheets(data, t, labels, "2026-11-30T12:00:00Z", 50000);
const sheet = (name: string) => sheets.find((s) => s.name === name)!.rows;

describe("tenantExportSheets", () => {
  it("starts with an About sheet, then one sheet per kind of record", () => {
    expect(sheets.map((s) => s.name)).toEqual([
      "About", "Stays", "Extra charges", "Stay payments", "Website requests", "Night reports", "Rooms", "Room types", "Rates", "Guests",
      "Payments", "Credit ledger", "Payments taken back", "Changed stays", "Check-outs undone", "Deposits", "Lost and found", "Waiting list",
    ]);
    const about = sheet("About");
    expect(about[1]).toEqual(["Hotel", "Lake View Guesthouse"]);
    expect(about).toContainEqual(["Extra charges", 2, null]);
    expect(about).toContainEqual(["Credit ledger", 0, null]);
    expect(about).toContainEqual(["Website requests", 1, "Only the first 50000 rows; ask for a full copy"]);
  });

  it("every row has as many cells as its header", () => {
    for (const s of sheets.slice(1)) for (const row of s.rows) expect(row).toHaveLength(s.rows[0].length);
  });

  it("shows each stay with room number, guest, rate and labels as on screen, and no photo path", () => {
    expect(sheet("Stays")[1]).toEqual([
      "s1", "101", "r1", "Tola B.", "c1", "Checked out", "Website", "2026-11-03", "2026-11-05", "2026-11-03T11:00:00Z", "2026-11-05T06:30:00Z",
      2, 0, 900, "Standard", 1800, 150, 1950, 0, "Kebele ID", "AB-1234", "Ethiopian", "Hawassa", "Addis Ababa", "Business", null, "Hana M.",
      "2026-11-02T09:00:00Z", null,
    ]);
  });

  it("gives charges and payments their stay's room and guest, with who added or took them", () => {
    const charges = sheet("Extra charges");
    expect(charges[1]).toEqual(["ch1", "s1", "101", "Tola B.", "2026-11-03T18:00:00Z", "Food", "Dinner", 200, null, "Hana M.", "q1"]);
    expect(charges[2].slice(7, 10)).toEqual([-50, "ch1", "Abebe D."]);
    expect(sheet("Stay payments")[1]).toEqual(["sp1", "s1", "101", "Tola B.", "2026-11-05T06:20:00Z", 1950, "Telebirr", "Abebe D.", "pay1", "q2", null, null]);
    expect(sheet("Payments")[1].slice(2, 7)).toEqual(["Tola B.", "c1", 1950, "Telebirr", "Abebe D."]);
  });

  it("labels requests, rooms and rates, and keeps guest text as text", () => {
    const request = sheet("Website requests")[1];
    expect(request[4]).toBe("Double");
    expect(request[8]).toBe("=HYPERLINK(\"x\")");
    expect(request.slice(9, 11)).toEqual(["Booked", "Abebe D."]);
    expect(sheet("Night reports")[1]).toEqual(["2026-11-03", "2026-11-03T21:00:00Z", "Abebe D.", "na1"]);
    expect(sheet("Rooms")[1].slice(0, 7)).toEqual(["101", "r1", "1", "Double", "t1", "Needs cleaning", "Yes"]);
    expect(sheet("Rates")[1].slice(2, 7)).toEqual(["Double", "t1", 900, "Yes", "No"]);
  });

  it("has what was changed, undone, asked in advance and found, with names instead of ids", () => {
    expect(sheet("Payments taken back")[1]).toEqual(["v1", "2026-11-06T06:20:00Z", "Hana M.", "Sara K.", "c2", 300, "pay9", "typed twice"]);
    expect(sheet("Changed stays")[1].slice(2)).toEqual(["Tola B.", "2026-11-03T12:00:00Z", "Abebe D.", "2026-11-03", "2026-11-03", "2026-11-04", "2026-11-05", "101", "101", 950, 900]);
    expect(sheet("Check-outs undone")[1].slice(2, 8)).toEqual(["101", "Tola B.", "2026-11-04T06:00:00Z", "2026-11-04T06:05:00Z", "Hana M.", "wrong room"]);
    expect(sheet("Deposits")[1].slice(2, 7)).toEqual(["101", "Tola B.", "DEP-ABC123", 900, "Paid"]);
    expect(sheet("Waiting list")[1].slice(2, 10)).toEqual(["Meron", "0911000009", "2026-12-10", "2026-12-12", null, 2, null, "Waiting"]);
    expect(sheet("Lost and found")[1].slice(1, 9)).toEqual(["2026-11-05", "Hana M.", "Room 101", "Phone charger", "Kept", null, null, null]);
  });

  it("gives each guest their balance, 0 when they owe nothing", () => {
    const guests = sheet("Guests");
    expect(guests[1][4]).toBe(0);
    expect(guests[2][4]).toBe(300.46);
    // The oldest debt still open, not the first one ever.
    expect(guests[2][5]).toBeNull();
    const ledger = table([
      { id: "g1", created_at: "2026-10-01T10:00:00Z", customer_id: "c2", type: "debt", amount: 500, ref_table: "ht_stays" },
      { id: "g2", created_at: "2026-10-02T10:00:00Z", customer_id: "c2", type: "repayment", amount: 500, ref_table: "payments" },
      { id: "g3", created_at: "2026-11-04T10:00:00Z", customer_id: "c2", type: "debt", amount: 300.46, ref_table: "ht_stays" },
    ]);
    expect(tenantExportSheets({ ...data, ledger }, t, labels, "2026-11-30T12:00:00Z", 50000).find((s) => s.name === "Guests")!.rows[2][5]).toBe("2026-11-04T10:00:00Z");
  });

  it("builds a workbook from the sheets (a zip that starts with PK)", () => {
    const file = buildXlsx(sheets);
    expect(Array.from(file.slice(0, 2))).toEqual([0x50, 0x4b]);
  });
});
