import { describe, expect, it } from "vitest";
import { BEACON_HEARTBEAT_MS, pendingSyncNotice, shouldSendBeacon, STALE_PENDING_MS } from "./sync-beacon";

describe("shouldSendBeacon", () => {
  it("sends the first report", () => {
    expect(shouldSendBeacon(null, { pending: 0, dead: 0 }, 0)).toBe(true);
  });
  it("sends when a count changed", () => {
    const last = { pending: 2, dead: 0, at: 1000 };
    expect(shouldSendBeacon(last, { pending: 1, dead: 0 }, 2000)).toBe(true);
    expect(shouldSendBeacon(last, { pending: 2, dead: 1 }, 2000)).toBe(true);
  });
  it("stays quiet when nothing changed until the heartbeat is due", () => {
    const last = { pending: 0, dead: 0, at: 1000 };
    expect(shouldSendBeacon(last, { pending: 0, dead: 0 }, 1000 + BEACON_HEARTBEAT_MS - 1)).toBe(false);
    expect(shouldSendBeacon(last, { pending: 0, dead: 0 }, 1000 + BEACON_HEARTBEAT_MS)).toBe(true);
  });
});

describe("pendingSyncNotice", () => {
  const now = Date.parse("2026-12-06T12:00:00Z");
  it("is null with no row or nothing waiting", () => {
    expect(pendingSyncNotice(null, now)).toBeNull();
    expect(pendingSyncNotice({ pending_sync: 0, dead_sync: 0, devices: 0, oldest_pending_at: null }, now)).toBeNull();
  });
  it("counts waiting entries and their age", () => {
    const n = pendingSyncNotice(
      { pending_sync: 3, dead_sync: 0, devices: 2, oldest_pending_at: "2026-12-06T09:30:00Z" },
      now,
    );
    expect(n).toEqual({ pending: 3, refused: 0, phones: 2, oldestHours: 2, urgent: false });
  });
  it("is urgent when entries waited too long", () => {
    const old = new Date(now - STALE_PENDING_MS).toISOString();
    expect(pendingSyncNotice({ pending_sync: 1, dead_sync: 0, devices: 1, oldest_pending_at: old }, now)?.urgent).toBe(true);
  });
  it("is urgent when the server refused something, with no age when nothing waits", () => {
    expect(pendingSyncNotice({ pending_sync: 0, dead_sync: 2, devices: 1, oldest_pending_at: null }, now)).toEqual({
      pending: 0,
      refused: 2,
      phones: 1,
      oldestHours: null,
      urgent: true,
    });
  });
  it("never shows a negative age from a phone clock ahead of the server", () => {
    const future = new Date(now + 60_000).toISOString();
    expect(pendingSyncNotice({ pending_sync: 1, dead_sync: 0, devices: 1, oldest_pending_at: future }, now)?.oldestHours).toBe(0);
  });
});
