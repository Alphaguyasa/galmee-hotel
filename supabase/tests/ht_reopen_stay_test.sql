-- ht_reopen_stay test. Run AFTER the migration (or in one rolled-back block with it); it RAISES so everything rolls back.
do $t$
declare t1 uuid; t2 uuid; own uuid := gen_random_uuid(); stf uuid := gen_random_uuid(); oth uuid := gen_random_uuid(); ty uuid; ra uuid; rb uuid; rc uuid; s1 uuid; s2 uuid; s3 uuid; s4 uuid;
  d date; r text := ''; msg text; x record; n numeric; c1 uuid;
begin
  insert into auth.users(id, aud, role, email) select u, 'authenticated', 'authenticated', u || '@test.invalid' from unnest(array[own, stf, oth]) u;
  insert into tenants(name, vertical) values ('RO A', 'hotel') returning id into t1;
  insert into tenants(name, vertical) values ('RO B', 'hotel') returning id into t2;
  insert into profiles(user_id, tenant_id, full_name, role) values (own, t1, 'Owner', 'owner'), (stf, t1, 'Desk', 'staff'), (oth, t2, 'Other', 'owner');
  d := private.ht_today();
  insert into ht_room_types(tenant_id, name, capacity) values (t1, 'Single', 1) returning id into ty;
  insert into ht_rate_plans(tenant_id, room_type_id, name, nightly_rate, is_default) values (t1, ty, 'Standard', 1000, true);
  insert into ht_rooms(tenant_id, number, room_type_id) values (t1, '1', ty) returning id into ra;
  insert into ht_rooms(tenant_id, number, room_type_id) values (t1, '2', ty) returning id into rb;
  insert into ht_rooms(tenant_id, number, room_type_id) values (t1, '3', ty) returning id into rc;
  perform set_config('request.jwt.claims', json_build_object('sub', own, 'role', 'authenticated')::text, true);
  set local role authenticated;
  s1 := ht_create_stay(p_room => ra, p_check_in => d, p_check_out => d + 3, p_guest_name => 'Wrong Room', p_check_in_now => true);
  s2 := ht_create_stay(p_room => rb, p_check_in => d, p_check_out => d + 1, p_guest_name => 'Came Today', p_check_in_now => true);
  s4 := ht_create_stay(p_room => rc, p_check_in => d, p_check_out => d + 1, p_guest_name => 'Yesterday', p_check_in_now => true);
  reset role;
  -- s1 has been here two nights already.
  update ht_stays set check_in = d - 2 where id = s1; update bookings set starts_at = private.ht_noon(d - 2) where id = (select booking_id from ht_stays where id = s1);
  set local role authenticated;
  perform ht_pay_stay(s1, 500, 'cash');
  perform ht_check_out(s1, 0, 'cash', null, true);
  select customer_id into c1 from ht_stays where id = s1;
  select balance into n from customer_balances where customer_id = c1; r := r || 'left on credit=' || trim_scale(n) || ' (expect 1500); ';

  perform set_config('request.jwt.claims', json_build_object('sub', stf, 'role', 'authenticated')::text, true);
  begin perform ht_reopen_stay(s1, 'Wrong room'); msg := 'ok'; exception when others then msg := sqlerrm; end; r := r || 'desk=' || msg || ' (expect not_allowed); ';
  perform set_config('request.jwt.claims', json_build_object('sub', oth, 'role', 'authenticated')::text, true);
  begin perform ht_reopen_stay(s1, 'Not mine'); msg := 'ok'; exception when others then msg := sqlerrm; end; r := r || 'other hotel=' || msg || ' (expect stay_not_found); ';
  perform set_config('request.jwt.claims', json_build_object('sub', own, 'role', 'authenticated')::text, true);
  begin perform ht_reopen_stay(s1, ' x '); msg := 'ok'; exception when others then msg := sqlerrm; end; r := r || 'no reason=' || msg || ' (expect reason_required); ';
  begin perform ht_reopen_stay(s2, 'Still here'); msg := 'ok'; exception when others then msg := sqlerrm; end; r := r || 'not checked out=' || msg || ' (expect bad_status); ';

  perform ht_reopen_stay(s1, ' Wrong   room ');
  select s.status || '/' || (s.check_out - d) || '/' || b.status || '/' || (s.checked_out_at is null) into msg from ht_stays s join bookings b on b.id = s.booking_id where s.id = s1;
  r := r || 'in the house again=' || msg || ' (expect in_house/0/checked_in/true); ';
  select balance into n from customer_balances where customer_id = c1; r := r || 'owes on credit=' || trim_scale(n) || ' (expect 0); ';
  select * into x from ht_stay_totals(s1); r := r || 'bill goes on=' || trim_scale(x.room_total) || '/' || trim_scale(x.paid_total) || '/' || trim_scale(x.balance) || ' (expect 2000/500/1500); ';
  select * into x from ht_stay_reopens where stay_id = s1; r := r || 'kept=' || trim_scale(x.room_total) || '/' || trim_scale(x.balance) || '/' || x.reason || '/' || x.created_by_name || ' (expect 2000/1500/Wrong room/Owner); ';
  perform ht_change_stay(s1, null, d + 2, null, null);
  begin perform ht_create_stay(p_room => ra, p_check_in => d, p_check_out => d + 1, p_guest_name => 'Next', p_check_in_now => true); msg := 'ok'; exception when others then msg := sqlerrm; end;
  r := r || 'his room is not free=' || msg || ' (expect room_taken); ';
  perform ht_check_out(s1, 1500, 'cash', null, false);
  select status || '/' || trim_scale(final_paid_total) || '/' || trim_scale(final_balance) into msg from ht_stays where id = s1; r := r || 'checked out for real=' || msg || ' (expect checked_out/2000/0); ';

  -- Came today and checked out today: due tomorrow. Then the room is given away and it cannot come back.
  perform ht_check_out(s2, 1000, 'cash', null, false);
  perform ht_reopen_stay(s2, 'Stays the night');
  select status || '/' || (check_out - d) into msg from ht_stays where id = s2; r := r || 'came today=' || msg || ' (expect in_house/1); ';
  perform ht_check_out(s2, 0, 'cash', null, false);
  select count(*) into n from ht_stay_payments where stay_id = s2; r := r || 'paid once=' || n || ' (expect 1); ';
  begin
    reset role; -- the room is free from noon of the day he came plus one night; give today's noon to someone else directly
    update bookings set starts_at = private.ht_noon(d) - interval '1 day', ends_at = private.ht_noon(d) where id = (select booking_id from ht_stays where id = s2);
    set local role authenticated;
    s3 := ht_create_stay(p_room => rb, p_check_in => d, p_check_out => d + 1, p_guest_name => 'New Guest', p_check_in_now => true);
  end;
  begin perform ht_reopen_stay(s2, 'Back again'); msg := 'ok'; exception when others then msg := sqlerrm; end; r := r || 'room given away=' || msg || ' (expect room_taken); ';
  select status into msg from ht_stays where id = s2; r := r || 'nothing changed=' || msg || ' (expect checked_out); ';

  perform ht_check_out(s4, 1000, 'cash', null, false);
  reset role; update ht_stays set checked_out_at = now() - interval '26 hours' where id = s4; set local role authenticated;
  begin perform ht_reopen_stay(s4, 'Yesterday'); msg := 'ok'; exception when others then msg := sqlerrm; end; r := r || 'the day after=' || msg || ' (expect too_late); ';

  begin update ht_stay_reopens set reason = 'other'; msg := 'ok'; exception when insufficient_privilege then msg := 'denied'; end; r := r || 'edit=' || msg || ' (expect denied); ';
  begin delete from ht_stay_reopens; msg := 'ok'; exception when insufficient_privilege then msg := 'denied'; end; r := r || 'delete=' || msg || ' (expect denied); ';
  perform set_config('request.jwt.claims', json_build_object('sub', oth, 'role', 'authenticated')::text, true);
  select count(*) into n from ht_stay_reopens; r := r || 'other hotel sees=' || n || ' (expect 0); ';
  perform set_config('role', 'anon', true); perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  begin perform ht_reopen_stay(s1, 'Nobody'); msg := 'ok'; exception when insufficient_privilege then msg := 'denied'; end; r := r || 'signed out=' || msg || ' (expect denied); ';
  reset role;
  raise exception 'RESULTS: %', r;
end $t$;
