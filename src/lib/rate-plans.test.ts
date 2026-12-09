import { describe, expect, it } from "vitest";
import { checkSeason, extraRateOptions, groupRatePlans, publicSeasons, seasonState, stayRate, type RatePlanDTO } from "./rate-plans";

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
    expect(groups[0].plans[1]).toEqual({ id: "p2", name: "Holiday season", rate: 900, isDefault: false, active: true, seasonFrom: null, seasonTo: null });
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

describe("checkSeason", () => {
  it("accepts no dates, or a first and last night up to a year apart", () => {
    expect(checkSeason("", " ")).toEqual({ ok: true, from: null, to: null });
    expect(checkSeason("2027-01-07", "2027-01-20")).toEqual({ ok: true, from: "2027-01-07", to: "2027-01-20" });
    expect(checkSeason("2027-01-07", "2027-01-07")).toEqual({ ok: true, from: "2027-01-07", to: "2027-01-07" });
    expect(checkSeason("2027-01-01", "2028-01-02")).toEqual({ ok: true, from: "2027-01-01", to: "2028-01-02" });
  });
  it("refuses one date alone, dates the wrong way round, more than a year, or junk", () => {
    expect(checkSeason("2027-01-07", "")).toEqual({ ok: false, error: "season_half" });
    expect(checkSeason("", "2027-01-07")).toEqual({ ok: false, error: "season_half" });
    expect(checkSeason("2027-01-20", "2027-01-07")).toEqual({ ok: false, error: "bad_dates" });
    expect(checkSeason("2027-01-01", "2028-01-03")).toEqual({ ok: false, error: "bad_dates" });
    expect(checkSeason("07/01/2027", "2027-01-20")).toEqual({ ok: false, error: "bad_dates" });
  });
});

describe("seasonState", () => {
  const plan = { seasonFrom: "2027-01-07", seasonTo: "2027-01-20" };
  it("tells whether the season is running, to come or over, counting both end nights", () => {
    expect(seasonState(plan, "2027-01-06")).toBe("upcoming");
    expect(seasonState(plan, "2027-01-07")).toBe("now");
    expect(seasonState(plan, "2027-01-20")).toBe("now");
    expect(seasonState(plan, "2027-01-21")).toBe("past");
    expect(seasonState({ seasonFrom: null, seasonTo: null }, "2027-01-10")).toBeNull();
  });
  it("carries the dates through grouping", () => {
    const [group] = groupRatePlans(types, [{ ...plans[1], season_from: "2027-01-07", season_to: "2027-01-20" }]);
    expect(group.plans[0]).toMatchObject({ seasonFrom: "2027-01-07", seasonTo: "2027-01-20" });
    expect(groupRatePlans(types, plans)[0].plans[0]).toMatchObject({ seasonFrom: null, seasonTo: null });
  });
});

describe("stayRate", () => {
  const plan = (id: string, name: string, rate: number, extra: Partial<RatePlanDTO> = {}): RatePlanDTO => ({
    id, name, rate, isDefault: false, active: true, seasonFrom: null, seasonTo: null, ...extra,
  });
  const groups = [
    {
      typeId: "double",
      typeName: "Double",
      plans: [
        plan("usual", "Usual", 1500, { isDefault: true }),
        plan("holiday", "Holiday season", 2200, { seasonFrom: "2026-12-20", seasonTo: "2027-01-31" }),
        plan("timket", "Timket week", 2600, { seasonFrom: "2027-01-17", seasonTo: "2027-01-22" }),
        plan("company", "Company", 1300),
        plan("old", "Old", 900, { active: false }),
      ],
    },
    { typeId: "single", typeName: "Single", plans: [plan("s-usual", "Usual", 900, { isDefault: true })] },
  ];
  const base = { groups, typeId: "double", checkIn: "2026-12-10", chosenPlanId: "", override: "" };

  it("uses the usual rate outside any season", () => {
    expect(stayRate(base)).toMatchObject({ kind: "usual", rate: 1500 });
  });
  it("uses a season covering the arrival night, the narrowest first", () => {
    expect(stayRate({ ...base, checkIn: "2026-12-20" })).toMatchObject({ kind: "season", rate: 2200, planName: "Holiday season" });
    expect(stayRate({ ...base, checkIn: "2027-01-19" })).toMatchObject({ kind: "season", rate: 2600, planName: "Timket week" });
    expect(stayRate({ ...base, checkIn: "2027-02-01" })).toMatchObject({ kind: "usual" });
  });
  it("a chosen rate wins over the season; a switched-off or other-type rate gives none", () => {
    expect(stayRate({ ...base, checkIn: "2026-12-25", chosenPlanId: "company" })).toMatchObject({ kind: "chosen", rate: 1300 });
    expect(stayRate({ ...base, chosenPlanId: "old" })).toEqual({ kind: "none" });
    expect(stayRate({ ...base, chosenPlanId: "s-usual" })).toEqual({ kind: "none" });
  });
  it("a typed rate wins over everything; junk is ignored", () => {
    expect(stayRate({ ...base, override: "1,800" })).toEqual({ kind: "override", rate: 1800 });
    expect(stayRate({ ...base, override: "abc" })).toMatchObject({ kind: "usual" });
  });
  it("gives none for an unknown room type", () => {
    expect(stayRate({ ...base, typeId: undefined })).toEqual({ kind: "none" });
  });
});

describe("publicSeasons", () => {
  const plan = (o: Partial<{ room_type_id: string; name: string; nightly_rate: number; season_from: string | null; season_to: string | null }>) => ({
    room_type_id: "t1",
    name: "Season",
    nightly_rate: 1500,
    season_from: "2026-12-20",
    season_to: "2027-01-10",
    ...o,
  });
  it("lists running and upcoming seasons of the type, soonest first", () => {
    const list = publicSeasons(
      [
        plan({ name: "Timket", season_from: "2027-01-15", season_to: "2027-01-22", nightly_rate: 1800 }),
        plan({ name: "Genna" }),
        plan({ name: "Other type", room_type_id: "t2" }),
        plan({ name: "Past", season_from: "2026-09-01", season_to: "2026-09-30" }),
        plan({ name: "No dates", season_from: null, season_to: null }),
      ],
      "t1",
      "2026-12-25",
    );
    expect(list.map((s) => `${s.name}:${s.now}`)).toEqual(["Genna:true", "Timket:false"]);
    expect(list[1].rate).toBe(1800);
  });
  it("shows a season on its last day and caps the list", () => {
    expect(publicSeasons([plan({})], "t1", "2027-01-10")).toHaveLength(1);
    expect(publicSeasons([plan({})], "t1", "2027-01-11")).toHaveLength(0);
    const many = [1, 2, 3, 4].map((i) => plan({ name: `S${i}`, season_from: `2027-0${i}-01`, season_to: `2027-0${i}-05` }));
    expect(publicSeasons(many, "t1", "2026-12-01")).toHaveLength(3);
  });
});
