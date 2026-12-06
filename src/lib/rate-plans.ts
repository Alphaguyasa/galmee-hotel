export type RatePlanRow = {
  id: string;
  room_type_id: string;
  name: string;
  nightly_rate: number | string;
  is_default: boolean;
  active: boolean;
};

export type RatePlanDTO = { id: string; name: string; rate: number; isDefault: boolean; active: boolean };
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
      .map((p) => ({ id: p.id, name: p.name, rate: Number(p.nightly_rate), isDefault: p.is_default, active: p.active }))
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
