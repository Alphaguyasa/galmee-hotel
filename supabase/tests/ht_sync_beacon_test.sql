-- Run after 20261130203000_ht_sync_beacon.sql. Uses the hotel and garage demo owners; the hotel owner is
-- briefly made staff to check the read gate. Everything is rolled back by the final raise.
do $t$
declare
  ta uuid; tb uuid; uo uuid; u2 uuid; r text := ''; msg text; n int; v record;
begin
  select id into ta from public.tenants where name = 'Galmee Hotel Demo';
  select id into tb from public.tenants where name = 'Galmee Garage Demo';
  select user_id into uo from public.profiles where tenant_id = ta and role = 'owner' limit 1;
  select user_id into u2 from public.profiles where tenant_id = tb and role = 'owner' limit 1;

  -- reception (staff) reports from two phones: 3 waiting, then 1 refused; staff cannot read the view
  update public.profiles set role = 'staff' where user_id = uo;
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', uo, 'role', 'authenticated')::text, true);
  perform public.ht_sync_beacon('desk-aaaa-1111', 3, 0, now() - interval '2 hours');
  perform public.ht_sync_beacon('desk-bbbb-2222', 0, 1, null);
  select count(*) into n from public.ht_pending_sync; r := r || 'staff_view=' || n || ' ';
  reset role;
  update public.profiles set role = 'owner' where user_id = uo;

  set local role authenticated;
  select * into v from public.ht_pending_sync;
  r := r || 'owner=' || v.pending_sync || '/' || v.dead_sync || '/' || v.devices || ' ';
  r := r || 'oldest2h=' || (v.oldest_pending_at between now() - interval '121 minutes' and now() - interval '119 minutes') || ' ';

  -- the first phone replays: upsert, not a second row
  perform public.ht_sync_beacon('desk-aaaa-1111', 0, 0, now());
  select count(*) into n from public.ht_sync_beacons; r := r || 'rows=' || n || ' ';
  select pending_sync, dead_sync, devices into v from public.ht_pending_sync;
  r := r || 'after_replay=' || v.pending_sync || '/' || v.dead_sync || '/' || v.devices || ' ';
  perform public.ht_sync_beacon('desk-bbbb-2222', 0, 0, null);
  select count(*) into n from public.ht_pending_sync; r := r || 'clear=' || n || ' ';

  -- another business sees none of the hotel's rows; same device id lands under its own tenant
  perform set_config('request.jwt.claims', json_build_object('sub', u2, 'role', 'authenticated')::text, true);
  perform public.ht_sync_beacon('desk-aaaa-1111', 5, 0, now());
  select count(*) into n from public.ht_sync_beacons; r := r || 'other_rows=' || n || ' ';
  select count(*) into n from public.ht_sync_beacons where tenant_id = ta; r := r || 'other_sees_hotel=' || n || ' ';

  begin perform public.ht_sync_beacon('x', 1, 0, null); msg := 'ran'; exception when invalid_parameter_value then msg := 'refused'; end;
  r := r || 'short_id=' || msg || ' ';
  begin perform public.ht_sync_beacon('desk-aaaa-1111', -1, 0, null); msg := 'ran'; exception when invalid_parameter_value then msg := 'refused'; end;
  r := r || 'negative=' || msg || ' ';
  begin update public.ht_sync_beacons set pending = 0; msg := 'ran'; exception when insufficient_privilege then msg := 'denied'; end;
  r := r || 'update=' || msg || ' ';
  begin insert into public.ht_sync_beacons(device_id, pending) values ('desk-cccc-3333', 1); msg := 'ran'; exception when insufficient_privilege then msg := 'denied'; end;
  r := r || 'insert=' || msg || ' ';
  perform set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid(), 'role', 'authenticated')::text, true);
  begin perform public.ht_sync_beacon('desk-dddd-4444', 1, 0, null); msg := 'ran'; exception when others then msg := 'denied'; end;
  r := r || 'non_member=' || msg || ' ';
  reset role;

  -- a wiped phone is ignored after 14 days
  update public.ht_sync_beacons set last_seen_at = now() - interval '15 days' where tenant_id = tb;
  select count(*) into n from public.ht_pending_sync where tenant_id = tb; r := r || 'stale=' || n || ' ';
  set local role anon;
  begin select count(*) into n from public.ht_pending_sync; msg := 'rows ' || n; exception when insufficient_privilege then msg := 'denied'; end;
  r := r || 'anon=' || msg;
  reset role;

  raise exception 'RESULTS: %', r;
end $t$;
-- expect: staff_view=0 owner=3/1/2 oldest2h=true rows=2 after_replay=0/1/1 clear=0 other_rows=1 other_sees_hotel=0
--         short_id=refused negative=refused update=denied insert=denied non_member=denied stale=0 anon=denied
