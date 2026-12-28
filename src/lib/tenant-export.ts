import { oldestOpenDebts, type DebtRow } from "@/lib/galmee/oldest-debt";
import type { XlsxCell, XlsxSheet } from "@/lib/xlsx";

type Row = Record<string, unknown>;
type Table = { rows: Row[]; truncated: boolean };

export type TenantExportInput = {
  tenantName: string;
  stays: Table;
  charges: Table;
  stayPayments: Table;
  requests: Table;
  nightAudits: Table;
  rooms: Table;
  roomTypes: Table;
  ratePlans: Table;
  customers: Table;
  balances: Table;
  payments: Table;
  ledger: Table;
  stayChanges: Table;
  stayReopens: Table;
  deposits: Table;
  lostFound: Table;
  waitlist: Table;
  repaymentVoids: Table;
  staff: Table;
};

/** Translator for keys under `export` (sheet.*, col.*, about.*, requestStatus.*, depositStatus.*, foundStatus.*, housekeeping.*, yes, no). */
export type ExportT = (key: string, values?: Record<string, string | number>) => string;

/** Labels the app already shows on screen: stay status, payment method, charge kind, booking source, ID type. */
export type ExportLabels = {
  stayStatus: (code: string) => string;
  method: (code: string) => string;
  kind: (code: string) => string;
  source: (code: string) => string;
  idType: (code: string) => string;
};

const text = (v: unknown): XlsxCell => (v === null || v === undefined || v === "" ? null : String(v));
const num = (v: unknown): XlsxCell => {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
};
const money = (v: unknown): XlsxCell => {
  const n = num(v);
  return typeof n === "number" ? Math.round(n * 100) / 100 : null;
};

function index(rows: Row[], key: string): Map<string, Row> {
  return new Map(rows.map((r) => [String(r[key]), r]));
}

/**
 * The owner's full export as workbook sheets: one sheet per kind of record, with room
 * numbers, guest, room type and staff names beside their ids so the file reads without the
 * app, and an "About" sheet first that says when it was made and whether any sheet hit the row cap.
 */
export function tenantExportSheets(
  data: TenantExportInput,
  t: ExportT,
  labels: ExportLabels,
  exportedAt: string,
  rowCap: number,
): XlsxSheet[] {
  const yesNo = (v: unknown): XlsxCell => (v === null || v === undefined ? null : v ? t("yes") : t("no"));
  const stays = index(data.stays.rows, "id");
  const rooms = index(data.rooms.rows, "id");
  const roomTypes = index(data.roomTypes.rows, "id");
  const ratePlans = index(data.ratePlans.rows, "id");
  const customers = index(data.customers.rows, "id");
  const balances = index(data.balances.rows, "customer_id");
  const owingSince = oldestOpenDebts(data.balances.rows as { customer_id: unknown; balance: unknown }[], data.ledger.rows as DebtRow[]);
  const payments = index(data.payments.rows, "id");
  const staff = index(data.staff.rows, "user_id");

  const lookup = (map: Map<string, Row>, id: unknown, field: string): XlsxCell =>
    id === null || id === undefined ? null : text(map.get(String(id))?.[field]);
  const label = (fn: (code: string) => string) => (v: unknown): XlsxCell => (v ? fn(String(v)) : null);
  const stayStatus = label(labels.stayStatus);
  const method = label(labels.method);
  const kind = label(labels.kind);
  const source = label(labels.source);
  const idType = label(labels.idType);
  const requestStatus = label((code) => t(`requestStatus.${code}`));
  const depositStatus = label((code) => t(`depositStatus.${code}`));
  const foundStatus = label((code) => t(`foundStatus.${code}`));
  const housekeeping = label((code) => t(`housekeeping.${code}`));
  const head = (...keys: string[]) => keys.map((k) => t(`col.${k}`));
  // Charges and payments carry the stay's room and guest so each line reads on its own.
  const stayRoom = (stayId: unknown): XlsxCell => lookup(rooms, stays.get(String(stayId))?.room_id, "number");
  const stayGuest = (stayId: unknown): XlsxCell => lookup(customers, stays.get(String(stayId))?.customer_id, "name");

  const sheets: { key: string; table: Table; rows: XlsxCell[][] }[] = [
    {
      key: "stays",
      table: data.stays,
      rows: [
        head(
          "id", "room", "roomId", "guest", "customerId", "status", "source", "checkIn", "checkOut", "checkedInAt", "checkedOutAt",
          "adults", "children", "nightlyRate", "ratePlan", "roomTotal", "chargesTotal", "paidTotal", "balance", "idType", "idNumber",
          "nationality", "comingFrom", "goingTo", "purpose", "notes", "createdBy", "created", "clientRef",
        ),
        ...data.stays.rows.map((r) => [
          text(r.id), lookup(rooms, r.room_id, "number"), text(r.room_id), lookup(customers, r.customer_id, "name"), text(r.customer_id),
          stayStatus(r.status), source(r.source), text(r.check_in), text(r.check_out), text(r.checked_in_at), text(r.checked_out_at),
          num(r.adults), num(r.children), money(r.nightly_rate), lookup(ratePlans, r.rate_plan_id, "name"), money(r.final_room_total),
          money(r.final_charges_total), money(r.final_paid_total), money(r.final_balance), idType(r.id_type), text(r.id_number),
          text(r.nationality), text(r.coming_from), text(r.going_to), text(r.purpose), text(r.notes), lookup(staff, r.created_by, "full_name"),
          text(r.created_at), text(r.client_ref),
        ]),
      ],
    },
    {
      key: "charges",
      table: data.charges,
      rows: [
        head("id", "stayId", "room", "guest", "created", "kind", "description", "amount", "reversesId", "addedBy", "clientRef"),
        ...data.charges.rows.map((r) => [
          text(r.id), text(r.stay_id), stayRoom(r.stay_id), stayGuest(r.stay_id), text(r.created_at), kind(r.kind), text(r.description),
          money(r.amount), text(r.reverses_id), lookup(staff, r.created_by, "full_name"), text(r.client_ref),
        ]),
      ],
    },
    {
      key: "stayPayments",
      table: data.stayPayments,
      rows: [
        head("id", "stayId", "room", "guest", "created", "amount", "method", "takenBy", "paymentId", "clientRef", "reversesPayment", "reason"),
        ...data.stayPayments.rows.map((r) => {
          const p = payments.get(String(r.payment_id));
          return [
            text(r.id), text(r.stay_id), stayRoom(r.stay_id), stayGuest(r.stay_id), text(r.created_at), money(r.amount), method(p?.method),
            // A payment taken back is a second line below zero, by whoever took it back.
            lookup(staff, r.reverses_id ? r.created_by : p?.user_id, "full_name"), text(r.payment_id), text(r.client_ref), text(r.reverses_id), text(r.reason),
          ];
        }),
      ],
    },
    {
      key: "requests",
      table: data.requests,
      rows: [
        head("id", "created", "guestName", "phone", "roomType", "checkIn", "checkOut", "adults", "message", "status", "handledBy", "stayId"),
        ...data.requests.rows.map((r) => [
          text(r.id), text(r.created_at), text(r.guest_name), text(r.phone), lookup(roomTypes, r.room_type_id, "name"), text(r.check_in),
          text(r.check_out), num(r.adults), text(r.message), requestStatus(r.status), lookup(staff, r.handled_by, "full_name"), text(r.stay_id),
        ]),
      ],
    },
    {
      key: "nightAudits",
      table: data.nightAudits,
      rows: [
        head("businessDate", "closedAt", "closedBy", "id"),
        ...data.nightAudits.rows.map((r) => [text(r.business_date), text(r.closed_at), lookup(staff, r.closed_by, "full_name"), text(r.id)]),
      ],
    },
    {
      key: "rooms",
      table: data.rooms,
      rows: [
        head("room", "id", "floor", "roomType", "roomTypeId", "housekeeping", "inService", "notes", "created"),
        ...data.rooms.rows.map((r) => [
          text(r.number), text(r.id), text(r.floor), lookup(roomTypes, r.room_type_id, "name"), text(r.room_type_id), housekeeping(r.housekeeping),
          yesNo(r.in_service), text(r.notes), text(r.created_at),
        ]),
      ],
    },
    {
      key: "roomTypes",
      table: data.roomTypes,
      rows: [
        head("id", "name", "description", "capacity", "sortOrder", "created"),
        ...data.roomTypes.rows.map((r) => [
          text(r.id), text(r.name), text(r.description), num(r.capacity), num(r.sort_order), text(r.created_at),
        ]),
      ],
    },
    {
      key: "ratePlans",
      table: data.ratePlans,
      rows: [
        head("id", "name", "roomType", "roomTypeId", "nightlyRate", "isDefault", "active", "seasonFrom", "seasonTo", "created"),
        ...data.ratePlans.rows.map((r) => [
          text(r.id), text(r.name), lookup(roomTypes, r.room_type_id, "name"), text(r.room_type_id), money(r.nightly_rate), yesNo(r.is_default),
          yesNo(r.active), text(r.season_from), text(r.season_to), text(r.created_at),
        ]),
      ],
    },
    {
      key: "customers",
      table: data.customers,
      rows: [
        head("id", "name", "phone", "creditLimit", "owes", "oldestDebt", "notes", "created"),
        ...data.customers.rows.map((r) => {
          const b = balances.get(String(r.id));
          return [
            text(r.id), text(r.name), text(r.phone), money(r.credit_limit), money(b?.balance ?? 0), text(owingSince.get(String(r.id))), text(r.notes),
            text(r.created_at),
          ];
        }),
      ],
    },
    {
      key: "payments",
      table: data.payments,
      rows: [
        head("id", "created", "customer", "customerId", "amount", "method", "takenBy", "reference", "refTable", "refId"),
        ...data.payments.rows.map((r) => [
          text(r.id), text(r.created_at), lookup(customers, r.customer_id, "name"), text(r.customer_id), money(r.amount), method(r.method),
          lookup(staff, r.user_id, "full_name"), text(r.reference), text(r.ref_table), text(r.ref_id),
        ]),
      ],
    },
    {
      key: "ledger",
      table: data.ledger,
      rows: [
        head("id", "created", "customer", "customerId", "type", "amount", "due", "notes"),
        ...data.ledger.rows.map((r) => [
          text(r.id), text(r.created_at), lookup(customers, r.customer_id, "name"), text(r.customer_id), text(r.type), money(r.amount),
          text(r.due_date), text(r.note),
        ]),
      ],
    },
    {
      key: "repaymentVoids",
      table: data.repaymentVoids,
      rows: [
        head("id", "undoneAt", "undoneBy", "customer", "customerId", "amount", "paymentId", "reason"),
        ...data.repaymentVoids.rows.map((r) => [
          text(r.id), text(r.created_at), text(r.created_by_name), lookup(customers, r.customer_id, "name"), text(r.customer_id), money(r.amount),
          text(r.payment_id), text(r.reason),
        ]),
      ],
    },
    {
      key: "stayChanges",
      table: data.stayChanges,
      rows: [
        head("id", "stayId", "guest", "changedAt", "changedBy", "oldCheckIn", "newCheckIn", "oldCheckOut", "newCheckOut", "oldRoom", "newRoom", "oldRate", "newRate"),
        ...data.stayChanges.rows.map((r) => [
          text(r.id), text(r.stay_id), stayGuest(r.stay_id), text(r.changed_at), lookup(staff, r.changed_by, "full_name"), text(r.old_check_in), text(r.new_check_in),
          text(r.old_check_out), text(r.new_check_out), lookup(rooms, r.old_room_id, "number"), lookup(rooms, r.new_room_id, "number"), money(r.old_rate), money(r.new_rate),
        ]),
      ],
    },
    {
      key: "stayReopens",
      table: data.stayReopens,
      rows: [
        head("id", "stayId", "room", "guest", "checkedOutAt", "undoneAt", "undoneBy", "reason", "roomTotal", "chargesTotal", "paidTotal", "balance"),
        ...data.stayReopens.rows.map((r) => [
          text(r.id), text(r.stay_id), stayRoom(r.stay_id), stayGuest(r.stay_id), text(r.checked_out_at), text(r.created_at), text(r.created_by_name), text(r.reason),
          money(r.room_total), money(r.charges_total), money(r.paid_total), money(r.balance),
        ]),
      ],
    },
    {
      key: "deposits",
      table: data.deposits,
      rows: [
        head("id", "stayId", "room", "guest", "reference", "amount", "status", "created", "askedBy", "decidedAt", "decidedBy", "txnRef", "paymentId"),
        ...data.deposits.rows.map((r) => [
          text(r.id), text(r.stay_id), stayRoom(r.stay_id), stayGuest(r.stay_id), text(r.ref_code), money(r.amount), depositStatus(r.status), text(r.created_at),
          lookup(staff, r.created_by, "full_name"), text(r.decided_at), lookup(staff, r.decided_by, "full_name"), text(r.pay_txn_ref), text(r.payment_id),
        ]),
      ],
    },
    {
      key: "lostFound",
      table: data.lostFound,
      rows: [
        head("id", "foundOn", "foundBy", "place", "description", "status", "stayId", "room", "guest", "closedAt", "closedBy", "notes"),
        ...data.lostFound.rows.map((r) => [
          text(r.id), text(r.found_on), lookup(staff, r.found_by, "full_name"), text(r.place), text(r.description), foundStatus(r.status), text(r.stay_id),
          stayRoom(r.stay_id), stayGuest(r.stay_id), text(r.closed_at), lookup(staff, r.closed_by, "full_name"), text(r.close_note),
        ]),
      ],
    },
    {
      key: "waitlist",
      table: data.waitlist,
      rows: [
        head("id", "created", "guestName", "phone", "checkIn", "checkOut", "roomType", "adults", "notes", "status", "addedBy", "closedAt", "closedBy"),
        ...data.waitlist.rows.map((r) => [
          text(r.id), text(r.created_at), text(r.guest_name), text(r.guest_phone), text(r.check_in), text(r.check_out), lookup(roomTypes, r.room_type_id, "name"), num(r.adults),
          text(r.note), t(`waitStatus.${r.closed_as ?? "waiting"}`), lookup(staff, r.created_by, "full_name"), text(r.closed_at), lookup(staff, r.closed_by, "full_name"),
        ]),
      ],
    },
  ];

  const about: XlsxCell[][] = [
    [t("about.field"), t("about.value")],
    [t("about.business"), data.tenantName],
    [t("about.exportedAt"), exportedAt],
    [t("about.dates"), t("about.datesNote")],
    [t("about.reversed"), t("about.reversedNote")],
    [t("about.photos"), t("about.photosNote")],
    [],
    [t("about.sheet"), t("about.rows")],
    ...sheets.map((s) => [t(`sheet.${s.key}`), s.rows.length - 1, s.table.truncated ? t("about.truncated", { cap: rowCap }) : null]),
  ];

  return [{ name: t("sheet.about"), rows: about }, ...sheets.map((s) => ({ name: t(`sheet.${s.key}`), rows: s.rows }))];
}
