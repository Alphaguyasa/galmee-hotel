import { describe, expect, it } from "vitest";
import { canDispose, daysHeld, lostFoundError, lostFoundMessage, MESSAGE_MAX } from "./lost-found";

describe("lost and found", () => {
  it("names the hotel and the item in every language, within the limit", () => {
    for (const lang of ["am", "om", "en"] as const) {
      const m = lostFoundMessage(lang, "Abebe Guesthouse", "Phone charger, white");
      expect(m).toContain("Abebe Guesthouse");
      expect(m).toContain("Phone charger, white");
    }
    expect(lostFoundMessage("en", "x".repeat(500), "y".repeat(200)).length).toBeLessThanOrEqual(MESSAGE_MAX);
  });

  it("lets owners and managers give an item away after 30 days only", () => {
    expect(daysHeld("2026-11-20", "2026-12-20")).toBe(30);
    expect(canDispose("2026-11-20", "2026-12-20", "owner")).toBe(true);
    expect(canDispose("2026-11-21", "2026-12-20", "manager")).toBe(false);
    expect(canDispose("2026-10-01", "2026-12-20", "staff")).toBe(false);
  });

  it("maps server refusals", () => {
    expect(lostFoundError("already_sent")).toBe("already_sent");
    expect(lostFoundError("closed")).toBe("closed");
    expect(lostFoundError("stay_not_found")).toBe("not_found");
    expect(lostFoundError("Could not find the table 'public.ht_lost_found' in the schema cache", "PGRST205")).toBe("unavailable");
    expect(lostFoundError("x")).toBe("generic");
  });
});
