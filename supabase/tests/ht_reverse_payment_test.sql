-- ht_reverse_payment. Always rolled back (ends with RAISE). Every value is listed; expected values are in the comment.
-- staff=not_allowed reason=reason_required totals=1000/700/300 (room/paid/balance before) after=100/900 twice=already_reversed
-- of_reversal=bad_payment other_hotel=payment_not_found income=100 summary=2/100/100/1/600 after_checkout=bad_status bill=1000/0 direct=denied anon=denied
do $t$
declare r text := ''; msg text; t1 uuid; t2 uuid; own uuid := gen_random_uuid(); stf uuid := gen_random_uuid(); oth uuid := gen_random_uuid();
  ty uuid; ra uuid; s1 uuid; p1 uuid; p2 uuid; rv uuid; d date; x record; j jsonb;
begin
  insert into auth.users(id, aud, role, email) select u, 'authenticated', 'authenticated', u || '@t.example' from unnest(array[own, stf, oth]) u;
  insert into tenants(name, vertical) values ('Undo Lodge', 'hotel') returning id into t1;
  insert into tenants(name, vertical) values ('Other Lodge', 'hotel') returning id into t2;
  insert into profiles(user_id, tenant_id, full_name, role) values (own, t1, 'Own', 'owner'), (stf, t1, 'Staff', 'staff'), (oth, t2, 'Oth', 'owner');
  if not has_table_privilege('authenticated', 'public.payments', 'select') then grant select on payments, customer_balances, tenants to authenticated; end if; -- local stub only
  d := private.ht_today();
  insert into ht_room_types(tenant_id, name, capacity) values (t1, 'Single', 1) returning id into ty;
  insert into ht_rate_plans(tenant_id, room_type_id, name, nightly_rate, is_default) values (t1, ty, 'Standard', 1000, true);
  insert into ht_rooms(tenant_id, number, room_type_id) values (t1, 'A', ty) returning id into ra;
  perform set_config('request.jwt.claims', json_build_object('sub', stf, 'role', 'authenticated')::text, true);
  set local role authenticated;
  s1 := ht_create_stay(p_room => ra, p_check_in => d, p_check_out => d + 1, p_guest_name => 'Guest One', p_check_in_now => true);
  p1 := ht_pay_stay(s1, 600, 'cash'); p2 := ht_pay_stay(s1, 100, 'cash');
  begin perform ht_reverse_payment(p1, 'Wrong room'); msg := 'ran'; exception when others then msg := sqlerrm; end; r := r || 'staff=' || msg;
  perform set_config('request.jwt.claims', json_build_object('sub', own, 'role', 'authenticated')::text, true);
  begin perform ht_reverse_payment(p1, ' x '); msg := 'ran'; exception when others then msg := sqlerrm; end; r := r || ' reason=' || msg;
  select * into x from ht_stay_totals(s1); r := r || ' totals=' || x.room_total || '/' || x.paid_total || '/' || x.balance;
  rv := ht_reverse_payment(p1, 'Wrong room');
  select * into x from ht_stay_totals(s1); r := r || ' after=' || x.paid_total || '/' || x.balance;
  begin perform ht_reverse_payment(p1, 'Wrong room'); msg := 'ran'; exception when others then msg := sqlerrm; end; r := r || ' twice=' || msg;
  begin perform ht_reverse_payment(rv, 'Wrong room'); msg := 'ran'; exception when others then msg := sqlerrm; end; r := r || ' of_reversal=' || msg;
  perform set_config('request.jwt.claims', json_build_object('sub', oth, 'role', 'authenticated')::text, true);
  begin perform ht_reverse_payment(p2, 'Not mine'); msg := 'ran'; exception when others then msg := sqlerrm; end; r := r || ' other_hotel=' || msg;
  perform set_config('request.jwt.claims', json_build_object('sub', own, 'role', 'authenticated')::text, true);
  select income into msg from ht_daily_report(d, d); r := r || ' income=' || msg;
  select * into x from ht_owner_summary where tenant_id = t1; r := r || ' summary=' || x.tx_count || '/' || x.sales_total || '/' || x.cash_total || '/' || (x.extra ->> 'cancelled_count') || '/' || (x.extra ->> 'cancelled_total');
  j := ht_check_out(s1, 900, 'cash');
  begin perform ht_reverse_payment(p2, 'Too late'); msg := 'ran'; exception when others then msg := sqlerrm; end; r := r || ' after_checkout=' || msg || ' bill=' || (j ->> 'paid_total') || '/' || (j ->> 'balance');
  begin update ht_stay_payments set amount = 1; msg := 'ran'; exception when insufficient_privilege then msg := 'denied'; end; r := r || ' direct=' || msg;
  reset role; perform set_config('request.jwt.claims', '{"role":"anon"}', true); set local role anon;
  begin perform ht_reverse_payment(p2, 'Nobody'); msg := 'ran'; exception when insufficient_privilege then msg := 'denied'; end; r := r || ' anon=' || msg;
  raise exception 'RESULTS %', r;
end $t$;
