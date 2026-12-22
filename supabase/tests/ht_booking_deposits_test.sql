-- Run after pending/20261209150000_ht_booking_deposits.sql (same rolled-back block). Uses the hotel demo owner.
-- Expected: RESULTS: amount_default=true second=deposit_open no_txn=txn_ref_required same_payment=true payments=1 method=telebirr
--   again=deposit_paid other_tenant=deposit_not_found direct_insert=denied sms_ok=true expired=1 stay=cancelled booking=cancelled released_sms=1
--   rerun=0 paid_untouched=paid anon=false auth_expire=false cron=1
do $t$
declare
  ta uuid; uo uuid; rm record; s1 uuid; s2 uuid; d1 uuid; d2 uuid; p1 uuid; p2 uuid; r text := ''; n int; v text; b text;
  d date := private.ht_today() + 40;
begin
  select id into ta from public.tenants where name = 'Galmee Hotel Demo';
  select user_id into uo from public.profiles where tenant_id = ta and role = 'owner' limit 1;
  update public.tenants set default_lang = 'en' where id = ta;
  insert into public.ht_sites(tenant_id, slug, display_name, telebirr_number, telebirr_name)
    values (ta, 'zz-test-' || substr(md5(random()::text), 1, 6), 'Test Lodge', '0911223344', 'Test Lodge PLC')
    on conflict (tenant_id) do update set telebirr_number = '0911223344', telebirr_name = 'Test Lodge PLC';

  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', uo, 'role', 'authenticated')::text, true);

  for rm in select id from public.ht_rooms where in_service order by number loop
    begin
      if s1 is null then
        s1 := public.ht_create_stay(p_room => rm.id, p_guest_name => 'Deposit Guest', p_guest_phone => '+251911000101', p_check_in => d, p_check_out => d + 2);
      else
        s2 := public.ht_create_stay(p_room => rm.id, p_guest_name => 'Late Guest', p_guest_phone => '+251911000102', p_check_in => d, p_check_out => d + 1);
        exit;
      end if;
    exception when others then if sqlerrm <> 'room_taken' then raise; end if;
    end;
  end loop;

  d1 := public.ht_request_deposit(s1);
  select (bd.amount = st.nightly_rate) into v from public.ht_booking_deposits bd join public.ht_stays st on st.id = bd.stay_id where bd.id = d1;
  r := r || 'amount_default=' || v || ' ';

  begin perform public.ht_request_deposit(s1); r := r || 'second=allowed '; exception when others then r := r || 'second=' || sqlerrm || ' '; end;
  begin perform public.ht_confirm_deposit(d1, '  '); r := r || 'no_txn=allowed '; exception when others then r := r || 'no_txn=' || sqlerrm || ' '; end;

  p1 := public.ht_confirm_deposit(d1, 'cg12ab34ef');
  p2 := public.ht_confirm_deposit(d1, 'cg12ab34ef');
  r := r || 'same_payment=' || (p1 = p2) || ' ';
  select count(*) into n from public.ht_stay_payments where stay_id = s1;
  r := r || 'payments=' || n || ' ';
  select pm.method::text into v from public.ht_stay_payments sp join public.payments pm on pm.id = sp.payment_id where sp.id = p1;
  r := r || 'method=' || v || ' ';
  begin perform public.ht_request_deposit(s1); r := r || 'again=allowed '; exception when others then r := r || 'again=' || sqlerrm || ' '; end;
  begin perform public.ht_confirm_deposit(gen_random_uuid(), 'X1234'); r := r || 'other_tenant=allowed '; exception when others then r := r || 'other_tenant=' || sqlerrm || ' '; end;
  begin
    insert into public.ht_booking_deposits(stay_id, amount, ref_code, expires_at) values (s2, 10, 'DEP-AAAAAA', now());
    r := r || 'direct_insert=allowed ';
  exception when insufficient_privilege then r := r || 'direct_insert=denied ';
  end;

  d2 := public.ht_request_deposit(s2, 150);
  reset role;
  select body into b from public.notifications where to_addr = '+251911000101' and body like '%Telebirr%' order by created_at desc limit 1;
  r := r || 'sms_ok=' || (b like '%0911223344 (Test Lodge PLC)%' and b like '%' || (select ref_code from public.ht_booking_deposits where id = d1) || '%') || ' ';

  n := private.ht_expire_deposits(now() + interval '25 hours');
  r := r || 'expired=' || n || ' ';
  select status into v from public.ht_stays where id = s2; r := r || 'stay=' || v || ' ';
  select b2.status into v from public.bookings b2 join public.ht_stays st on st.booking_id = b2.id where st.id = s2; r := r || 'booking=' || v || ' ';
  select count(*) into n from public.notifications where to_addr = '+251911000102' and body like '%has been released%';
  r := r || 'released_sms=' || n || ' ';
  r := r || 'rerun=' || private.ht_expire_deposits(now() + interval '25 hours') || ' ';
  select status into v from public.ht_booking_deposits where id = d1; r := r || 'paid_untouched=' || v || ' ';
  r := r || 'anon=' || has_function_privilege('anon', 'public.ht_request_deposit(uuid,numeric)', 'execute') || ' ';
  r := r || 'auth_expire=' || has_function_privilege('authenticated', 'private.ht_expire_deposits(timestamptz)', 'execute') || ' ';
  r := r || 'cron=' || (select count(*) from cron.job where jobname = 'ht-expire-deposits');
  raise exception 'RESULTS: %', r;
end $t$;
