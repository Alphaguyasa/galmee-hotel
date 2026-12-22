-- ht_change_stay: longer/shorter stay, room move, rate, who may do what. Always rolled back (ends with RAISE).
-- Expected (all "ok"): see the names; any "FAIL" is a failing check.
do $t$
declare
  r text := ''; fails int := 0; oks int := 0;
  t1 uuid; t2 uuid; own uuid := gen_random_uuid(); stf uuid := gen_random_uuid(); oth uuid := gen_random_uuid();
  ty uuid; ty2 uuid; ra uuid; rb uuid; rc uuid; rx uuid; s1 uuid; s2 uuid; s3 uuid; s4 uuid; d date; n int; x numeric; bk uuid; msg text;
begin
  insert into auth.users(id, aud, role, email) values (own,'authenticated','authenticated',own||'@t.example'),(stf,'authenticated','authenticated',stf||'@t.example'),(oth,'authenticated','authenticated',oth||'@t.example');
  insert into tenants(name, vertical) values ('Change Lodge','hotel') returning id into t1;
  insert into tenants(name, vertical) values ('Other Lodge','hotel') returning id into t2;
  insert into profiles(user_id, tenant_id, full_name, role) values (own,t1,'Own','owner'),(stf,t1,'Staff','staff'),(oth,t2,'Oth','owner');
  d := private.ht_today();
  insert into ht_room_types(tenant_id, name, capacity) values (t1,'Single',1) returning id into ty;
  insert into ht_room_types(tenant_id, name, capacity) values (t2,'Single',1) returning id into ty2;
  insert into ht_rate_plans(tenant_id, room_type_id, name, nightly_rate, is_default) values (t1,ty,'Standard',500,true);
  insert into ht_rooms(tenant_id, number, room_type_id) values (t1,'A',ty) returning id into ra;
  insert into ht_rooms(tenant_id, number, room_type_id) values (t1,'B',ty) returning id into rb;
  insert into ht_rooms(tenant_id, number, room_type_id, in_service) values (t1,'C',ty,false) returning id into rc;
  insert into ht_rooms(tenant_id, number, room_type_id) values (t2,'X',ty2) returning id into rx;

  perform set_config('request.jwt.claims', json_build_object('sub',stf,'role','authenticated')::text, true);
  set local role authenticated;

  -- s1: in room A since two days ago (moved back in time below), due out tomorrow. s2: reserved in A from +3 to +5.
  s1 := ht_create_stay(p_room=>ra, p_check_in=>d, p_check_out=>d+1, p_guest_name=>'Guest One', p_check_in_now=>true);
  s2 := ht_create_stay(p_room=>ra, p_check_in=>d+3, p_check_out=>d+5, p_guest_name=>'Guest Two');
  reset role;
  update bookings set starts_at = private.ht_noon(d-2) where id = (select booking_id from ht_stays where id = s1);
  update ht_stays set check_in = d-2, checked_in_at = now() - interval '2 days' where id = s1;
  set local role authenticated;

  perform ht_change_stay(s1, p_check_out=>d+3);
  select check_out = d+3 into strict msg from ht_stays where id = s1;
  if msg::boolean then oks := oks+1; else fails := fails+1; r := r||' FAIL extend'; end if;
  select ends_at = private.ht_noon(d+3) into msg from bookings where id = (select booking_id from ht_stays where id = s1);
  if msg::boolean then oks := oks+1; else fails := fails+1; r := r||' FAIL booking_end'; end if;

  begin perform ht_change_stay(s1, p_check_out=>d+4); fails := fails+1; r := r||' FAIL overlap allowed'; exception when others then
    if sqlerrm like '%room_taken%' then oks := oks+1; else fails := fails+1; r := r||' FAIL overlap '||sqlerrm; end if; end;
  begin perform ht_change_stay(s1, p_check_out=>d-1); fails := fails+1; r := r||' FAIL past out allowed'; exception when others then
    if sqlerrm like '%bad_dates%' then oks := oks+1; else fails := fails+1; r := r||' FAIL pastout '||sqlerrm; end if; end;
  begin perform ht_change_stay(s1, p_check_in=>d-1); fails := fails+1; r := r||' FAIL in-house arrival moved'; exception when others then
    if sqlerrm like '%bad_dates%' then oks := oks+1; else fails := fails+1; r := r||' FAIL arrival '||sqlerrm; end if; end;
  begin perform ht_change_stay(s1, p_nightly_rate=>100); fails := fails+1; r := r||' FAIL staff rate'; exception when others then
    if sqlerrm like '%rate_override_not_allowed%' then oks := oks+1; else fails := fails+1; r := r||' FAIL rate '||sqlerrm; end if; end;
  begin perform ht_change_stay(s1, p_room=>rc); fails := fails+1; r := r||' FAIL out of service'; exception when others then
    if sqlerrm like '%room_out_of_service%' then oks := oks+1; else fails := fails+1; r := r||' FAIL oos '||sqlerrm; end if; end;
  begin perform ht_change_stay(s1, p_room=>rx); fails := fails+1; r := r||' FAIL other hotel room'; exception when others then
    if sqlerrm like '%room_not_found%' then oks := oks+1; else fails := fails+1; r := r||' FAIL otherroom '||sqlerrm; end if; end;

  -- Move mid-stay: two nights in A stay in A, B from today. A is free again from today and dirty.
  select booking_id into bk from ht_stays where id = s1;
  perform ht_change_stay(s1, p_room=>rb);
  select count(*) into n from bookings where id = bk and status = 'done' and resource_id = ra and ends_at = private.ht_noon(d);
  if n = 1 then oks := oks+1; else fails := fails+1; r := r||' FAIL old booking'; end if;
  select count(*) into n from bookings b join ht_stays s on s.booking_id = b.id where s.id = s1 and b.resource_id = rb and b.starts_at = private.ht_noon(d) and b.ends_at = private.ht_noon(d+3) and s.room_id = rb;
  if n = 1 then oks := oks+1; else fails := fails+1; r := r||' FAIL new booking'; end if;
  select count(*) into n from ht_rooms where id = ra and housekeeping = 'dirty';
  if n = 1 then oks := oks+1; else fails := fails+1; r := r||' FAIL dirty'; end if;
  s3 := ht_create_stay(p_room=>ra, p_check_in=>d, p_check_out=>d+2, p_guest_name=>'Guest Three', p_check_in_now=>true);
  oks := oks+1;
  select room_total into x from ht_stay_totals(s1);
  if x = 1000 then oks := oks+1; else fails := fails+1; r := r||' FAIL folio '||x; end if;
  -- Straight back into A: taken now.
  begin perform ht_change_stay(s1, p_room=>ra); fails := fails+1; r := r||' FAIL back allowed'; exception when others then
    if sqlerrm like '%room_taken%' then oks := oks+1; else fails := fails+1; r := r||' FAIL back '||sqlerrm; end if; end;
  -- Moved today and leaves today: check-out must not break on the new booking.
  perform ht_check_out(s1, 1000, 'cash');
  select count(*) into n from ht_stays s join bookings b on b.id = s.booking_id where s.id = s1 and s.status = 'checked_out' and s.check_out = d and b.status = 'cancelled';
  if n = 1 then oks := oks+1; else fails := fails+1; r := r||' FAIL checkout after move'; end if;
  begin perform ht_change_stay(s1, p_check_out=>d+9); fails := fails+1; r := r||' FAIL left guest changed'; exception when others then
    if sqlerrm like '%bad_status%' then oks := oks+1; else fails := fails+1; r := r||' FAIL left '||sqlerrm; end if; end;

  -- Arrived today: a move the same day just takes the other room, no zero-length booking.
  s4 := ht_create_stay(p_room=>rb, p_check_in=>d+20, p_check_out=>d+21, p_guest_name=>'Guest Four');
  select booking_id into bk from ht_stays where id = s3;
  begin perform ht_change_stay(s3, p_room=>rb, p_check_out=>d+2); 
    select count(*) into n from ht_stays where id = s3 and booking_id = bk and room_id = rb;
    if n = 1 then oks := oks+1; else fails := fails+1; r := r||' FAIL same-day move'; end if;
  exception when others then
    -- B is held for one minute by the guest who left it today.
    if sqlerrm like '%room_taken%' then fails := fails+1; r := r||' FAIL same-day taken'; else fails := fails+1; r := r||' FAIL same-day '||sqlerrm; end if; end;

  -- Reserved: new days, then the past is refused.
  perform ht_change_stay(s2, p_check_in=>d+6, p_check_out=>d+9);
  select count(*) into n from ht_stays s join bookings b on b.id = s.booking_id where s.id = s2 and s.check_in = d+6 and b.starts_at = private.ht_noon(d+6) and b.ends_at = private.ht_noon(d+9) and b.status = 'booked';
  if n = 1 then oks := oks+1; else fails := fails+1; r := r||' FAIL reserved days'; end if;
  begin perform ht_change_stay(s2, p_check_in=>d-1); fails := fails+1; r := r||' FAIL reserve past'; exception when others then
    if sqlerrm like '%bad_dates%' then oks := oks+1; else fails := fails+1; r := r||' FAIL respast '||sqlerrm; end if; end;

  -- Owner may set the rate; unchanged call writes nothing; the log says who.
  perform set_config('request.jwt.claims', json_build_object('sub',own,'role','authenticated')::text, true);
  perform ht_change_stay(s2, p_nightly_rate=>450);
  perform ht_change_stay(s2, p_nightly_rate=>450);
  select count(*) into n from ht_stay_changes where stay_id = s2;
  if n = 2 then oks := oks+1; else fails := fails+1; r := r||' FAIL log '||n; end if;
  select count(*) into n from ht_stay_changes where stay_id = s2 and changed_by = own and old_rate = 500 and new_rate = 450;
  if n = 1 then oks := oks+1; else fails := fails+1; r := r||' FAIL log who'; end if;
  begin insert into ht_stay_changes(stay_id, old_check_in,new_check_in,old_check_out,new_check_out,old_room_id,new_room_id,old_rate,new_rate) values (s2,d,d,d,d,ra,ra,1,1); fails := fails+1; r := r||' FAIL direct insert';
  exception when insufficient_privilege then oks := oks+1; end;

  perform set_config('request.jwt.claims', json_build_object('sub',oth,'role','authenticated')::text, true);
  select count(*) into n from ht_stay_changes;
  if n = 0 then oks := oks+1; else fails := fails+1; r := r||' FAIL other hotel reads'; end if;
  begin perform ht_change_stay(s2, p_check_out=>d+10); fails := fails+1; r := r||' FAIL other hotel changes'; exception when others then
    if sqlerrm like '%stay_not_found%' then oks := oks+1; else fails := fails+1; r := r||' FAIL othch '||sqlerrm; end if; end;
  reset role;
  if not has_function_privilege('anon','public.ht_change_stay(uuid,date,date,uuid,numeric)','execute') then oks := oks+1; else fails := fails+1; r := r||' FAIL anon'; end if;
  raise exception 'RESULTS: ok=% fail=% %', oks, fails, r;
end $t$;
