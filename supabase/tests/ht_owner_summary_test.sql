-- ht_owner_summary test. Run with Supabase `execute_sql` after the migration (or wrapped with it in one block);
-- it RAISES so everything rolls back. Uses the existing demo owners (no auth.users writes) and two new test rooms,
-- and compares before/after, so the hotel demo data is fine.
do $$
declare
  th uuid := '8b0b2242-324d-4514-9c17-e0ac0b3ab678';  -- Galmee Hotel Demo
  us uuid := '1523e26e-58e9-4cfa-bb59-b8a9e5eea7f2';  -- its owner
  up uuid := 'b2a3e6ed-0def-44d1-89da-37d08f451de2';  -- Galmee Pharmacy Demo owner
  rt uuid; r1 uuid; r2 uuid; s1 uuid; s2 uuid; out jsonb; left_owing numeric;
  b record; x record; r text := '';
  today date := (now() at time zone 'Africa/Addis_Ababa')::date;
begin
  select id into rt from public.ht_room_types where tenant_id = th order by sort_order limit 1;
  insert into public.ht_rooms(tenant_id, room_type_id, number) values (th, rt, 'T901') returning id into r1;
  insert into public.ht_rooms(tenant_id, room_type_id, number) values (th, rt, 'T902') returning id into r2;

  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', us, 'role', 'authenticated')::text, true);
  select * into b from public.ht_owner_summary;
  r := r || 'rows=' || (select count(*) from public.ht_owner_summary) || ' (expect 1); ';
  r := r || 'day=' || (b.day = today) || ' (expect true); ';

  s1 := public.ht_create_stay(r1, today, today + 1, null, 'Summary Test One', '0911000911', null, 1000, p_check_in_now => true);
  perform public.ht_pay_stay(s1, 400, 'cash');
  perform public.ht_pay_stay(s1, 300, 'telebirr');
  out := public.ht_check_out(s1, 0, 'cash', null, true);
  select greatest(final_balance, 0) into left_owing from public.ht_stays where id = s1;
  s2 := public.ht_create_stay(r2, today + 1, today + 3, null, 'Summary Test Two', '0911000912', null, 900);

  select * into x from public.ht_owner_summary;
  r := r || 'tx+' || (x.tx_count - b.tx_count) || ' sales+' || (x.sales_total - b.sales_total) || ' cash+' || (x.cash_total - b.cash_total)
       || ' (expect tx+2 sales+700.00 cash+400.00); ';
  r := r || 'left owing>0=' || (left_owing > 0) || ' credit+ = owed+ = left owing: '
       || ((x.credit_total - b.credit_total) = left_owing and (x.owed_total - b.owed_total) = left_owing) || ' (expect true true); ';
  r := r || 'attention+' || (x.attention_count - b.attention_count)
       || ' telebirr+' || ((x.extra->>'telebirr_total')::numeric - (b.extra->>'telebirr_total')::numeric)
       || ' checkins+' || ((x.extra->>'checkins_today')::int - (b.extra->>'checkins_today')::int)
       || ' in_house+' || ((x.extra->>'in_house')::int - (b.extra->>'in_house')::int)
       || ' (expect attention+1 telebirr+300.00 checkins+1 in_house+0); ';
  r := r || 'rooms counted=' || ((x.extra->>'rooms_in_service')::int
       = (select count(*) from public.ht_rooms where tenant_id = th and in_service)) || ' (expect true); ';
  r := r || 'no names=' || (x.extra::text not like '%Summary Test%' and x.extra::text not like '%0911000911%') || ' (expect true); ';

  perform set_config('request.jwt.claims', json_build_object('sub', up, 'role', 'authenticated')::text, true);
  r := r || 'pharmacy owner sees hotel=' || (select count(*) from public.ht_owner_summary) || ' (expect 0); ';

  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  begin
    perform 1 from public.ht_owner_summary;
    r := r || 'anon=allowed (expect permission denied); ';
  exception when insufficient_privilege then r := r || 'anon=permission denied (expect permission denied); ';
  end;
  perform set_config('role', 'postgres', true);
  r := r || 'authenticated may write=' || (has_table_privilege('authenticated', 'public.ht_owner_summary', 'UPDATE')
       or has_table_privilege('authenticated', 'public.ht_owner_summary', 'INSERT')) || ' (expect false); ';
  raise exception 'HT_SUMMARY_TEST_RESULTS: %', r;
end $$;
