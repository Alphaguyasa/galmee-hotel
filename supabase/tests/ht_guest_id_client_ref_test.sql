-- Run after 20261206180000_ht_guest_id_client_ref.sql. Uses the hotel demo owner; rolled back by the final raise.
do $t$
declare
  ta uuid; uo uuid; rm record; s uuid; ref uuid := gen_random_uuid(); st record; r text := ''; n int; d date := private.ht_today();
begin
  select id into ta from public.tenants where name = 'Galmee Hotel Demo';
  select user_id into uo from public.profiles where tenant_id = ta and role = 'owner' limit 1;
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', uo, 'role', 'authenticated')::text, true);

  -- a reservation for tonight in the first free room
  for rm in select id from public.ht_rooms where in_service order by number loop
    begin
      s := public.ht_create_stay(p_room => rm.id, p_guest_name => 'Test Guest', p_check_in => d, p_check_out => d + 1);
      exit;
    exception when others then if sqlerrm <> 'room_taken' then raise; end if;
    end;
  end loop;
  r := r || 'reserved=' || (s is not null) || ' ';

  -- the queued check-in, then its replay with the same client_ref
  perform public.ht_set_guest_id(p_stay => s, p_id_type => 'kebele', p_id_number => 'AB1234', p_check_in => true, p_client_ref => ref);
  perform public.ht_set_guest_id(p_stay => s, p_id_type => 'kebele', p_id_number => 'AB1234', p_check_in => true, p_client_ref => ref);
  select status, id_number into st from public.ht_stays where id = s;
  r := r || 'replay=' || st.status || '/' || st.id_number || ' ';

  -- the online form (no client_ref) still works
  perform public.ht_set_guest_id(p_stay => s, p_id_type => 'kebele', p_id_number => 'AB1235', p_check_in => true);
  select id_number into st from public.ht_stays where id = s;
  r := r || 'online=' || st.id_number || ' ';
  reset role;

  select count(*) into n from pg_proc where proname = 'ht_set_guest_id' and pronamespace = 'public'::regnamespace;
  r := r || 'overloads=' || n || ' ';
  r := r || 'anon=' || has_function_privilege('anon', 'public.ht_set_guest_id(uuid,text,text,text,text,text,text,text,boolean,uuid)', 'execute');
  raise exception 'RESULTS: %', r;
end $t$;
-- Expected: RESULTS: reserved=true replay=in_house/AB1234 online=AB1235 overloads=1 anon=false
