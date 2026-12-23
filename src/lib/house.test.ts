import { describe, expect, it } from "vitest";
import { houseIsEmpty, wifiCode } from "./house";
import { houseSchema } from "@/server/validation";

describe("what the house tells its guests", () => {
  it("writes the Wi-Fi code phones read", () => {
    expect(wifiCode("Hotel", "selam123")).toBe("WIFI:T:WPA;S:Hotel;P:selam123;;");
    expect(wifiCode("Hotel; 2", 'a\\b:"c')).toBe('WIFI:T:WPA;S:Hotel\\; 2;P:a\\\\b\\:\\"c;;');
    expect(wifiCode("Open", null)).toBe("WIFI:T:nopass;S:Open;;");
  });
  it("knows when there is nothing to tell", () => {
    const none = { wifiName: null, wifiPassword: null, breakfast: null, leaveBy: null, notes: null };
    expect(houseIsEmpty(none)).toBe(true);
    expect(houseIsEmpty({ ...none, leaveBy: "10:00" })).toBe(false);
  });
  it("checks the fields: a password needs a name and at least 8 characters, as Wi-Fi does", () => {
    const ok = (o: object) => houseSchema.safeParse({ wifiName: "", wifiPassword: "", breakfast: "", leaveBy: "", notes: "", ...o });
    expect(ok({}).data).toEqual({ wifiName: null, wifiPassword: null, breakfast: null, leaveBy: null, notes: null });
    expect(ok({ wifiPassword: "selam123" }).success).toBe(false);
    expect(ok({ wifiName: "Hotel", wifiPassword: "short" }).success).toBe(false);
    expect(ok({ wifiName: "Hotel", wifiPassword: " selam 123" }).data?.wifiPassword).toBe(" selam 123");
  });
});
