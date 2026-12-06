import { describe, expect, it } from "vitest";
import { extraRateOptions, groupRatePlans } from "./rate-plans";

const types = [
  { id: "t1", name: "Single" },
  { id: "t2", name: "Double" },
];
const plans = [
  { id: "p3", room_type_id: "t1", name: "Old rate", nightly_rate: 500, is_default: false, active: false },
  { id: "p2", room_type_id: "t1", name: "Holiday season", nightly_rate: "900.00", is_default: false, active: true },
  { id: "p1", room_type_id: "t1", name: "Standard", nightly_rate: "700.00", is_default: true, active: true },
  { id: "p4", room_type_id: "t2", name: "Company", nightly_rate: 1000, is_default: false, active: true },
];

describe("groupRatePlans", () => {
  it("puts the usual rate first, then rates in use, then switched-off ones", () => {
    const groups = groupRatePlans(types, plans);
    expect(groups[0].plans.map((p) => p.id)).toEqual(["p1", "p2", "p3"]);
    expect(groups[0].plans[1]).toEqual({ id: "p2", name: "Holiday season", rate: 900, isDefault: false, active: true });
  });
  it("keeps a room type with no usual rate, and one with no rates", () => {
    const groups = groupRatePlans([...types, { id: "t3", name: "Suite" }], plans);
    expect(groups[1].plans.map((p) => p.id)).toEqual(["p4"]);
    expect(groups[2]).toEqual({ typeId: "t3", typeName: "Suite", plans: [] });
  });
});

describe("extraRateOptions", () => {
  it("lists active rates that are not the usual one, with the room type and price", () => {
    const options = extraRateOptions(groupRatePlans(types, plans), (n) => `${n} Br`);
    expect(options).toEqual([
      { value: "p2", label: "Single · Holiday season · 900 Br" },
      { value: "p4", label: "Double · Company · 1000 Br" },
    ]);
  });
});
