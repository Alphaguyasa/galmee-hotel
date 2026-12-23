import { typedNumber } from "@/lib/galmee/typed-number";

export type RatePlanRow = {
  id: string;
  room_type_id: string;
  name: string;
  nightly_rate: number | string;
  is_default: boolean;
  active: boolean;
  season_from?: string | null;
  season_to?: string | null;
};

export type RatePlanDTO = {
  id: string;
  name: string;
  rate: number;
  isDefault: boolean;
  active: boolean;
  /** First and last arrival night the rate applies by itself (Gregorian yyyy-mm-dd), or null for no dates. */
  seasonFrom: string | null;
  seasonTo: string | null;
};
export type RoomTypeRatesDTO = { typeId: string; typeName: string; plans: RatePlanDTO[] };

/**
 * Rates grouped under their room type, in the order the settings screen shows them:
 * the rate used for every booking first, then other rates in use, then switched-off ones, each by name.
 */
export function groupRatePlans(types: { id: string; name: string }[], plans: RatePlanRow[]): RoomTypeRatesDTO[] {
  const rank = (p: RatePlanDTO) => (p.isDefault ? 0 : p.active ? 1 : 2);
  return types.map((type) => ({
    typeId: type.id,
    typeName: type.name,
    plans: plans
      .filter((p) => p.room_type_id === type.id)
      .map((p) => ({
        id: p.id,
        name: p.name,
        rate: Number(p.nightly_rate),
        isDefault: p.is_default,
        active: p.active,
        seasonFrom: p.season_from ?? null,
        seasonTo: p.season_to ?? null,
      }))
      .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name)),
  }));
}

/**
 * Extra rates reception can pick on the new-stay form ("Holiday season", "Company"): active and not the usual one.
 * The usual rate is the empty choice; the server checks the rate belongs to the chosen room's type.
 */
export function extraRateOptions(groups: RoomTypeRatesDTO[], formatRate: (n: number) => string): { value: string; label: string }[] {
  return groups.flatMap((g) =>
    g.plans
      .filter((p) => p.active && !p.isDefault)
      .map((p) => ({ value: p.id, label: `${g.typeName} · ${p.name} · ${formatRate(p.rate)}` })),
  );
}

export const MAX_SEASON_DAYS = 366;

export type SeasonCheck = { ok: true; from: string | null; to: string | null } | { ok: false; error: "season_half" | "bad_dates" };

/**
 * Checks the two season dates from the rates form the same way the database does: both or neither,
 * the last night not before the first, and at most a year apart. Empty strings mean "no dates".
 */
export function checkSeason(from: string, to: string): SeasonCheck {
  const f = from.trim();
  const t = to.trim();
  if (!f && !t) return { ok: true, from: null, to: null };
  if (!f || !t) return { ok: false, error: "season_half" };
  const day = /^\d{4}-\d{2}-\d{2}$/;
  if (!day.test(f) || !day.test(t)) return { ok: false, error: "bad_dates" };
  const a = Date.parse(`${f}T00:00:00Z`);
  const b = Date.parse(`${t}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b) || b < a) return { ok: false, error: "bad_dates" };
  if ((b - a) / 86_400_000 > MAX_SEASON_DAYS) return { ok: false, error: "bad_dates" };
  return { ok: true, from: f, to: t };
}

/** Where today falls against a rate's season: running now, still to come, over, or no dates at all. */
export function seasonState(plan: Pick<RatePlanDTO, "seasonFrom" | "seasonTo">, today: string): "now" | "upcoming" | "past" | null {
  if (!plan.seasonFrom || !plan.seasonTo) return null;
  if (today < plan.seasonFrom) return "upcoming";
  if (today > plan.seasonTo) return "past";
  return "now";
}


export type StayRate =
  | { kind: "override"; rate: number }
  | { kind: "chosen" | "season" | "usual"; rate: number; planName: string; seasonTo: string | null }
  | { kind: "none" };

/**
 * The nightly rate a new stay will get, worked out the way the database does when it saves the stay:
 * a typed rate (owner/manager) over a chosen rate, a chosen rate over a season covering the arrival night
 * (narrowest season first), a season over the usual rate. A chosen rate of another room type gives none.
 */
export function stayRate(x: {
  groups: RoomTypeRatesDTO[];
  typeId: string | undefined;
  checkIn: string;
  chosenPlanId: string;
  override: string;
}): StayRate {
  const typed = typedNumber(x.override);
  if (typed !== null) return { kind: "override", rate: typed };
  const plans = x.groups.find((g) => g.typeId === x.typeId)?.plans ?? [];
  if (x.chosenPlanId) {
    const p = plans.find((q) => q.id === x.chosenPlanId && q.active);
    return p ? { kind: "chosen", rate: p.rate, planName: p.name, seasonTo: p.seasonTo } : { kind: "none" };
  }
  const span = (p: RatePlanDTO) => Date.parse(`${p.seasonTo}T00:00:00Z`) - Date.parse(`${p.seasonFrom}T00:00:00Z`);
  const season = plans
    .filter((p) => p.active && !p.isDefault && p.seasonFrom && p.seasonTo && x.checkIn >= p.seasonFrom && x.checkIn <= p.seasonTo)
    .sort((a, b) => span(a) - span(b))[0];
  if (season) return { kind: "season", rate: season.rate, planName: season.name, seasonTo: season.seasonTo };
  const usual = plans.find((p) => p.isDefault && p.active);
  return usual ? { kind: "usual", rate: usual.rate, planName: usual.name, seasonTo: null } : { kind: "none" };
}

export type PublicSeason = { name: string; rate: number; from: string; to: string; now: boolean };

/**
 * The season rates a guest sees under a room type on the website: running now or still to come
 * (never past ones), soonest first, at most `limit`.
 */
export function publicSeasons(
  plans: { room_type_id: string; name: string; nightly_rate: number | string; season_from: string | null; season_to: string | null }[],
  typeId: string,
  today: string,
  limit = 3,
): PublicSeason[] {
  return plans
    .filter((p) => p.room_type_id === typeId && p.season_from && p.season_to && p.season_to >= today)
    .map((p) => ({ name: p.name, rate: Number(p.nightly_rate), from: p.season_from!, to: p.season_to!, now: p.season_from! <= today }))
    .sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : a.name.localeCompare(b.name)))
    .slice(0, limit);
}
