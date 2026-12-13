import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { createOfflineQueue } from "./galmee/offline-queue";
import { createSyncEngine, type RpcResult } from "./galmee/offline-sync";
import { checkInRpcArgs, moneyRpcArgs, QUEUEABLE_RPCS, queuedAmount, queuedKind, waitingForStay } from "./offline-money";

const STAY = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const REF = "11111111-2222-4333-8444-555555555555";

describe("moneyRpcArgs", () => {
  it("maps a payment form to ht_pay_stay with its client_ref", () => {
    expect(moneyRpcArgs("ht_pay_stay", { stay: STAY, amount: "450", method: "telebirr", reference: "", clientRef: REF })).toEqual({
      p_stay: STAY,
      p_amount: 450,
      p_method: "telebirr",
      p_reference: undefined,
      p_client_ref: REF,
    });
  });
  it("maps a charge form to ht_add_charge", () => {
    expect(moneyRpcArgs("ht_add_charge", { stay: STAY, kind: "laundry", description: " shirts ", amount: "120.5", clientRef: REF })).toEqual({
      p_stay: STAY,
      p_kind: "laundry",
      p_description: "shirts",
      p_amount: 120.5,
      p_client_ref: REF,
    });
  });
  it("refuses bad forms", () => {
    expect(moneyRpcArgs("ht_pay_stay", { stay: STAY, amount: "0", method: "cash", clientRef: REF })).toBeNull();
    expect(moneyRpcArgs("ht_pay_stay", { stay: STAY, amount: "10", method: "card", clientRef: REF })).toBeNull();
    expect(moneyRpcArgs("ht_add_charge", { stay: "x", kind: "food", amount: "10", clientRef: REF })).toBeNull();
  });
  it("reads a queued amount", () => {
    expect(queuedAmount({ p_amount: 450 })).toBe(450);
    expect(queuedAmount({})).toBe(0);
  });
});

describe("hotel payments offline", () => {
  it("queues a payment while offline and sends it once when back", async () => {
    let online = false;
    const sent: string[] = [];
    const queue = createOfflineQueue({ dbName: `ht-test-${Math.random()}`, rpcs: QUEUEABLE_RPCS });
    const engine = createSyncEngine({
      queue,
      isOnline: () => online,
      call: async (rpc, args): Promise<RpcResult> => {
        sent.push(`${rpc}:${String(args.p_client_ref)}`);
        return { data: null, error: null, status: 204 };
      },
    });
    const args = moneyRpcArgs("ht_pay_stay", { stay: STAY, amount: "300", method: "cash", clientRef: REF })!;
    expect((await engine.callOrQueue("ht_pay_stay", args)).status).toBe("queued");
    expect((await queue.counts()).pending).toBe(1);
    online = true;
    await engine.replayNow();
    await engine.replayNow();
    expect(sent).toEqual([`ht_pay_stay:${REF}`]);
    expect((await queue.counts()).pending).toBe(0);
  });
});

describe("checkInRpcArgs", () => {
  const form = { stay: STAY, idType: "kebele", idNumber: " AB 123 ", nationality: "Ethiopian", comingFrom: "Hawassa", goingTo: "", purpose: "Work", photoPath: "", clientRef: REF };
  it("maps the check-in form to ht_set_guest_id with check-in on and its client_ref", () => {
    expect(checkInRpcArgs(form)).toEqual({
      p_stay: STAY,
      p_id_type: "kebele",
      p_id_number: "AB 123",
      p_nationality: "Ethiopian",
      p_coming_from: "Hawassa",
      p_going_to: undefined,
      p_purpose: "Work",
      p_photo_path: undefined,
      p_check_in: true,
      p_client_ref: REF,
    });
  });
  it("refuses a missing ID number, an unknown ID type, or a photo from another stay", () => {
    expect(checkInRpcArgs({ ...form, idNumber: "A" })).toBeNull();
    expect(checkInRpcArgs({ ...form, idType: "library" })).toBeNull();
    expect(checkInRpcArgs({ ...form, photoPath: "t/other/photo.jpg" })).toBeNull();
  });
  it("names each waiting entry", () => {
    expect(queuedKind("ht_set_guest_id")).toBe("checkIn");
    expect(queuedKind("ht_add_charge")).toBe("charge");
    expect(queuedKind("ht_pay_stay")).toBe("payment");
  });
});

describe("waitingForStay", () => {
  const e = (rpc: string, stay: string, amount?: number, state = "pending") => ({ rpc, state, args: { p_stay: stay, p_amount: amount } });
  it("adds up this stay's waiting payments and charges and notes a waiting check-in", () => {
    const w = waitingForStay(
      [e("ht_pay_stay", "s1", 500), e("ht_add_charge", "s1", 80.5), e("ht_pay_stay", "s1", 100.1), e("ht_set_guest_id", "s1"), e("ht_pay_stay", "s2", 999), e("ht_pay_stay", "s1", 50, "dead")],
      "s1",
    );
    expect(w.payments).toBe(600.1);
    expect(w.charges).toBe(80.5);
    expect(w.checkIn).toBe(true);
    expect(w.lines.map((l) => l.kind)).toEqual(["payment", "charge", "payment", "checkIn"]);
  });
  it("is empty when nothing waits for the stay", () => {
    expect(waitingForStay([e("ht_pay_stay", "s2", 10)], "s1")).toEqual({ payments: 0, charges: 0, checkIn: false, lines: [] });
  });
});
