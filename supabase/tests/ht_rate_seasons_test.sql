-- Run after 20261206173000_ht_rate_seasons.sql. Uses the hotel demo owner and the garage demo owner.
-- Everything is rolled back by the final raise.
do $t$
declare
  ta uuid; tb uuid; uo uuid; ub uuid; rt uuid; rm uuid; season uuid; usual numeric; s uuid; v record; r text := ''; msg text; n int;
  d0 date := current_date + 200;
begin
  select id into ta from public.tenants where name = 'Galmee Hotel Demo';
  select id into tb from public.tenants where name = 'Galmee Garage Demo';
  select user_id into uo from public.profiles where tenant_id = ta and role = 'owner' limit 1;
  select user_id into ub from public.profiles where tenant_id = tb and role = 'owner' limit 1;

  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', uo, 'role', 'authenticated')::text, true);
  select ro.id, ro.room_type_id into rm, rt from public.ht_rooms ro where ro.in_service order by ro.number limit 1;
  select nightly_rate into usual from public.ht_rate_plans where room_type_id = rt and is_default and active;

  -- a 10-day season and a narrower 2-day one inside it
  insert into public.ht_rate_plans (room_type_id, name, nightly_rate, season_from, season_to)
  values (rt, 'T season', usual + 300, d0, d0 + 9) returning id into season;
  insert into public.ht_rate_plans (room_type_id, name, nightly_rate, season_from, season_to)
  values (rt, 'T peak', usual + 500, d0 + 4, d0 + 5);

  s := public.ht_create_stay(p_room => rm, p_guest_name => 'Test Guest', p_check_in => d0 + 1, p_check_out => d0 + 2);
  select nightly_rate, rate_plan_id into v from public.ht_stays where id = s;
  r := r || 'in_season=' || (v.nightly_rate = usual + 300 and v.rate_plan_id = season) || ' ';

  s := public.ht_create_stay(p_room => rm, p_guest_name => 'Test Guest', p_check_in => d0 + 4, p_check_out => d0 + 5);
  select nightly_rate into v from public.ht_stays where id = s;
  r := r || 'narrowest=' || (v.nightly_rate = usual + 500) || ' ';

  s := public.ht_create_stay(p_room => rm, p_guest_name => 'Test Guest', p_check_in => d0 + 20, p_check_out => d0 + 21);
  select nightly_rate into v from public.ht_stays where id = s;
  r := r || 'outside=' || (v.nightly_rate = usual) || ' ';

  -- a switched-off season is ignored; a chosen rate still wins
  update public.ht_rate_plans set active = false where name in ('T season', 'T peak') and room_type_id = rt;
  s := public.ht_create_stay(p_room => rm, p_guest_name => 'Test Guest', p_check_in => d0 + 2, p_check_out => d0 + 3);
  select nightly_rate into v from public.ht_stays where id = s;
  r := r || 'off_ignored=' || (v.nightly_rate = usual) || ' ';

  -- bad dates are refused
  begin
    insert into public.ht_rate_plans (room_type_id, name, nightly_rate, season_from, season_to) values (rt, 'T bad', 1, d0 + 5, d0);
    r := r || 'backwards=accepted ';
  exception when check_violation then r := r || 'backwards=refused '; end;
  begin
    insert into public.ht_rate_plans (room_type_id, name, nightly_rate, season_from) values (rt, 'T half', 1, d0);
    r := r || 'half=accepted ';
  exception when check_violation then r := r || 'half=refused '; end;
  begin
    update public.ht_rate_plans set season_from = d0, season_to = d0 + 1 where room_type_id = rt and is_default;
    r := r || 'usual_dated=accepted ';
  exception when check_violation then r := r || 'usual_dated=refused '; end;

  -- another business sees none of it
  perform set_config('request.jwt.claims', json_build_object('sub', ub, 'role', 'authenticated')::text, true);
  select count(*) into n from public.ht_rate_plans where season_from is not null;
  r := r || 'other_tenant=' || n;
  reset role;

  raise exception 'RESULTS: %', r;
end $t$;
-- Expected: RESULTS: in_season=true narrowest=true outside=true off_ignored=true backwards=refused half=refused usual_dated=refused other_tenant=0
