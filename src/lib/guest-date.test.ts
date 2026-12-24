import { describe, expect, it } from "vitest";
import { guestDate, paperLang } from "./guest-date";

describe("days on what the guest takes along", () => {
  it("has the guest's own calendar beside ours in English only", () => {
    expect(guestDate("2026-12-24", "en")).toBe("Tahsas 15, 2019 E.C. (24 Dec 2026)");
    expect(guestDate("2026-12-24", "en", { withEra: false })).toBe("Tahsas 15, 2019 (24 Dec 2026)");
    expect(guestDate("2026-12-24", "om", { withEra: false })).toBe("Mudde 15, 2019");
    expect(guestDate("2026-12-24", "am")).toBe("ታኅሣሥ 15, 2019 ዓ.ም.");
  });

  it("goes by the day in Addis Ababa, also around midnight and new year", () => {
    expect(guestDate("2026-12-31T21:30:00Z", "en", { withEra: false })).toMatch(/\(1 Jan 2027\)$/);
  });

  it("takes the language asked for, or the one of the screen", () => {
    expect([paperLang("om", "am"), paperLang("fr", "am"), paperLang(undefined, "en")]).toEqual(["om", "am", "en"]);
  });
});
