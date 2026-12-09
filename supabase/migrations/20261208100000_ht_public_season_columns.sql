-- Public hotel page: let visitors see season rates ("Holiday season: 2,200 birr, Tahsas 11 to Tir 23").
-- anon already reads active rate plans of published hotels (policy ht_rate_plans_public) but only the
-- columns id, tenant_id, room_type_id, nightly_rate, is_default, active. This adds the rate's name and
-- its season dates. Nothing else changes; no row becomes visible that was not visible before.
grant select (name, season_from, season_to) on public.ht_rate_plans to anon;
