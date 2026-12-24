-- ht_waitlist_people test. Run AFTER the migration (or in one rolled-back block with it); it RAISES so everything rolls back.
do $t$
declare t1 uuid; t2 uuid; own uuid := gen_random_uuid(); stf uuid := gen_random_uuid(); oth uuid := gen_random_uuid(); ty uuid; ty2 uuid; ra uuid; s1 uuid; w uuid; d date; r text := ''; msg text; n int;
begin
  insert into auth.users(id, aud, role, email) select u, 'authenticated', 'authenticated', u || '@test.invalid' from unnest(array[own, stf, oth]) u;
  insert into tenants(name, vertical) values ('WL A', 'hotel') returning id into t1;
  insert into tenants(name, vertical) values ('WL B', 'hotel') returning id into t2;
  insert into profiles(user_id, tenant_id, full_name, role) values (own, t1, 'Owner', 'owner'), (stf, t1, 'Desk', 'staff'), (oth, t2, 'Other', 'owner');
  d := private.ht_today();
  insert into ht_room_types(tenant_id, name, capacity) values (t1, 'Single', 1) returning id into ty;
  insert into ht_room_types(tenant_id, name, capacity) values (t2, 'Theirs', 1) returning id into ty2;
  insert into ht_rate_plans(tenant_id, room_type_id, name, nightly_rate, is_default) values (t1, ty, 'Standard', 1000, true);
  insert into ht_rooms(tenant_id, number, room_type_id) values (t1, '1', ty) returning id into ra;
  perform set_config('request.jwt.claims', json_build_object('sub', stf, 'role', 'authenticated')::text, true);
  set local role authenticated;
  insert into ht_waitlist(guest_name, guest_phone, room_type_id, check_in, check_out, adults, note) values ('Abel', '0911223344', ty, d + 3, d + 5, 2, 'Ground floor') returning id into w;
  select (tenant_id = t1) || '/' || (created_by = stf) || '/' || adults into msg from ht_waitlist where id = w; r := r || 'desk adds=' || msg || ' (expect true/true/2); ';
  begin insert into ht_waitlist(guest_name, check_in, check_out) values ('Abel', d + 3, d + 3); msg := 'ok'; exception when others then msg := sqlstate; end; r := r || 'no nights=' || msg || ' (expect 23514); ';
  begin insert into ht_waitlist(guest_name, room_type_id, check_in, check_out) values ('Abel', ty2, d, d + 1); msg := 'ok'; exception when others then msg := sqlstate; end; r := r || 'kind of another hotel=' || msg || ' (expect 23503); ';
  begin insert into ht_waitlist(tenant_id, guest_name, check_in, check_out) values (t2, 'Abel', d, d + 1); msg := 'ok'; exception when others then msg := sqlstate; end; r := r || 'for another hotel=' || msg || ' (expect 42501); ';
  begin update ht_waitlist set guest_name = 'X'; msg := 'ok'; exception when others then msg := sqlstate; end; r := r || 'edit=' || msg || ' (expect 42501); ';
  begin delete from ht_waitlist; msg := 'ok'; exception when others then msg := sqlstate; end; r := r || 'delete=' || msg || ' (expect 42501); ';
  perform set_config('request.jwt.claims', json_build_object('sub', oth, 'role', 'authenticated')::text, true);
  select count(*) into n from ht_waitlist; r := r || 'other hotel reads=' || n || ' (expect 0); ';
  begin perform ht_waitlist_close(w, 'gone'); msg := 'ok'; exception when others then msg := sqlerrm; end; r := r || 'other hotel closes=' || msg || ' (expect request_not_found); ';
  perform set_config('request.jwt.claims', json_build_object('sub', stf, 'role', 'authenticated')::text, true);
  begin perform ht_waitlist_close(w, 'lost'); msg := 'ok'; exception when others then msg := sqlerrm; end; r := r || 'closed as nonsense=' || msg || ' (expect bad_status); ';
  perform ht_waitlist_close(w, 'booked'); perform ht_waitlist_close(w, 'gone');
  select closed_as || '/' || (closed_by = stf) || '/' || (closed_at is not null) into msg from ht_waitlist where id = w; r := r || 'closed twice keeps the first=' || msg || ' (expect booked/true/true); ';

  s1 := ht_create_stay(p_room => ra, p_check_in => d, p_check_out => d + 2, p_guest_name => 'Family', p_check_in_now => true);
  perform ht_set_people(s1, 2, 1);
  select adults || '/' || children || '/' || trim_scale(nightly_rate) into msg from ht_stays where id = s1; r := r || 'people=' || msg || ' (expect 2/1/1000); ';
  begin perform ht_set_people(s1, 0, 1); msg := 'ok'; exception when others then msg := sqlerrm; end; r := r || 'nobody=' || msg || ' (expect bad_people); ';
  begin perform ht_set_people(s1, 1, null); msg := 'ok'; exception when others then msg := sqlerrm; end; r := r || 'children not said=' || msg || ' (expect bad_people); ';
  perform set_config('request.jwt.claims', json_build_object('sub', oth, 'role', 'authenticated')::text, true);
  begin perform ht_set_people(s1, 1, 0); msg := 'ok'; exception when others then msg := sqlerrm; end; r := r || 'people of another hotel=' || msg || ' (expect stay_not_found); ';
  perform set_config('request.jwt.claims', json_build_object('sub', own, 'role', 'authenticated')::text, true);
  perform ht_check_out(s1, 0, 'cash', null, true);
  begin perform ht_set_people(s1, 1, 0); msg := 'ok'; exception when others then msg := sqlerrm; end; r := r || 'after the check-out=' || msg || ' (expect bad_status); ';
  reset role; delete from ht_room_types where id = ty2; set local role anon; perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  begin perform 1 from ht_waitlist; msg := 'ok'; exception when others then msg := sqlstate; end; r := r || 'the public reads=' || msg || ' (expect 42501); ';
  begin perform ht_waitlist_close(w, 'gone'); msg := 'ok'; exception when others then msg := sqlstate; end; r := r || 'the public closes=' || msg || ' (expect 42501); ';
  begin perform ht_set_people(s1, 1, 0); msg := 'ok'; exception when others then msg := sqlstate; end; r := r || 'the public sets people=' || msg || ' (expect 42501); ';
  reset role;
  raise exception 'RESULTS: %', r;
end $t$;
