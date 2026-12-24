-- ht_house test. Run AFTER the migration (or in one rolled-back block with it); it RAISES so everything rolls back.
do $t$
declare t1 uuid; t2 uuid; own uuid := gen_random_uuid(); mgr uuid := gen_random_uuid(); stf uuid := gen_random_uuid(); oth uuid := gen_random_uuid(); r text := ''; msg text; n int;
begin
  insert into auth.users(id, aud, role, email) select u, 'authenticated', 'authenticated', u || '@test.invalid' from unnest(array[own, mgr, stf, oth]) u;
  insert into tenants(name, vertical) values ('HO A', 'hotel') returning id into t1;
  insert into tenants(name, vertical) values ('HO B', 'hotel') returning id into t2;
  insert into profiles(user_id, tenant_id, full_name, role) values (own, t1, 'Owner', 'owner'), (mgr, t1, 'Manager', 'manager'), (stf, t1, 'Desk', 'staff'), (oth, t2, 'Other', 'owner');
  perform set_config('request.jwt.claims', json_build_object('sub', own, 'role', 'authenticated')::text, true);
  set local role authenticated;
  insert into ht_house(tenant_id, wifi_name, wifi_password) values (t1, 'Hotel', 'selam123') on conflict (tenant_id) do update set wifi_name = excluded.wifi_name, wifi_password = excluded.wifi_password;
  perform set_config('request.jwt.claims', json_build_object('sub', mgr, 'role', 'authenticated')::text, true);
  insert into ht_house(tenant_id, wifi_name, wifi_password, breakfast) values (t1, 'Hotel 2', 'selam456', '7 to 10') on conflict (tenant_id) do update set wifi_name = excluded.wifi_name, wifi_password = excluded.wifi_password, breakfast = excluded.breakfast;
  perform set_config('request.jwt.claims', json_build_object('sub', stf, 'role', 'authenticated')::text, true);
  select wifi_name || '/' || wifi_password || '/' || breakfast into msg from ht_house; r := r || 'desk reads=' || msg || ' (expect Hotel 2/selam456/7 to 10); ';
  update ht_house set wifi_name = 'X'; get diagnostics n = row_count; r := r || 'desk writes=' || n || ' (expect 0); ';
  perform set_config('request.jwt.claims', json_build_object('sub', oth, 'role', 'authenticated')::text, true);
  select count(*) into n from ht_house; r := r || 'other hotel reads=' || n || ' (expect 0); ';
  begin insert into ht_house(tenant_id, wifi_name) values (t1, 'X') on conflict (tenant_id) do update set wifi_name = 'X'; msg := 'ok'; exception when others then msg := sqlstate; end; r := r || 'other hotel writes=' || msg || ' (expect 42501); ';
  perform set_config('request.jwt.claims', json_build_object('sub', own, 'role', 'authenticated')::text, true);
  begin update ht_house set wifi_name = null; msg := 'ok'; exception when others then msg := sqlstate; end; r := r || 'password without a name=' || msg || ' (expect 23514); ';
  begin delete from ht_house; msg := 'ok'; exception when others then msg := sqlstate; end; r := r || 'delete=' || msg || ' (expect 42501); ';
  reset role; set local role anon;
  begin perform 1 from ht_house; msg := 'ok'; exception when others then msg := sqlstate; end; r := r || 'the public=' || msg || ' (expect 42501); ';
  reset role;
  raise exception 'RESULTS: %', r;
end $t$;
