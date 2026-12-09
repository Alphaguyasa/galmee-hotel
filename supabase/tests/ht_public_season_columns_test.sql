-- Run after the grant. Read-only checks; raises to end.
do $$
declare r text := '';
begin
  r := r || 'anon name=' || has_column_privilege('anon', 'public.ht_rate_plans', 'name', 'select') || ' (expect true); ';
  r := r || 'anon season_from=' || has_column_privilege('anon', 'public.ht_rate_plans', 'season_from', 'select') || ' (expect true); ';
  r := r || 'anon season_to=' || has_column_privilege('anon', 'public.ht_rate_plans', 'season_to', 'select') || ' (expect true); ';
  r := r || 'anon created_at=' || has_column_privilege('anon', 'public.ht_rate_plans', 'created_at', 'select') || ' (expect false); ';
  r := r || 'anon insert=' || has_table_privilege('anon', 'public.ht_rate_plans', 'insert') || ' (expect false); ';
  raise exception 'RESULTS: %', r;
end $$;
