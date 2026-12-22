-- Test for 20261220100000_ht_lost_found.sql (run after it). Always rolls back; prints RESULTS: ...
do $test$
declare
  ta uuid := gen_random_uuid(); tb uuid := gen_random_uuid();
  uo uuid := gen_random_uuid(); us uuid := gen_random_uuid(); ub uuid := gen_random_uuid();
  c_tg uuid; c_sms uuid; s_tg uuid; s_sms uuid; s_b uuid; cb uuid;
  i1 uuid; i2 uuid; i3 uuid; n int; v text; res text := '';
begin
  insert into public.tenants(id, name, vertical) values (ta, 'Hotel A', 'hotel'), (tb, 'Hotel B', 'hotel');
  if to_regclass('auth.users') is not null then  -- live: profiles point at real sign-in users
    insert into auth.users(id, aud, role, email) select u, 'authenticated', 'authenticated', 'htl-' || u || '@test.invalid'
      from unnest(array[uo, us, ub]) u;
  end if;
  insert into public.profiles(user_id, tenant_id, full_name, role) values (uo, ta, 'Owner', 'owner'), (us, ta, 'Housekeeping', 'staff'), (ub, tb, 'B owner', 'owner');
  insert into public.customers(tenant_id, name, telegram_chat_id) values (ta, 'Guest TG', '555123') returning id into c_tg;
  insert into public.customers(tenant_id, name, phone) values (ta, 'Guest SMS', '0911 22 33 44') returning id into c_sms;
  insert into public.customers(tenant_id, name, phone) values (tb, 'B guest', '0911000000') returning id into cb;
  insert into public.ht_stays(tenant_id, customer_id) values (ta, c_tg) returning id into s_tg;
  insert into public.ht_stays(tenant_id, customer_id) values (ta, c_sms) returning id into s_sms;
  insert into public.ht_stays(tenant_id, customer_id) values (tb, cb) returning id into s_b;

  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', us, 'role', 'authenticated')::text, true);
  i1 := public.ht_lost_found_add(s_tg, 'Room 12', 'Phone charger, white');
  i2 := public.ht_lost_found_add(s_sms, 'Room 3', 'Black jacket');
  i3 := public.ht_lost_found_add(null, 'Restaurant', 'Umbrella');
  select count(*) into n from public.ht_lost_found;
  res := res || format('staff adds and sees=%s (expect 3); ', n);
  begin perform public.ht_lost_found_add(s_b, null, 'x item'); v := 'added'; exception when others then v := sqlerrm; end;
  res := res || format('other hotel stay=%s (expect stay_not_found); ', v);
  begin insert into public.ht_lost_found(description) values ('direct'); v := 'inserted'; exception when others then v := 'denied'; end;
  res := res || format('direct insert=%s (expect denied); ', v);

  res := res || format('notify telegram=%s (expect telegram); ', public.ht_lost_found_notify(i1, 'Hotel A: we found your phone charger.'));
  res := res || format('notify sms=%s (expect sms); ', public.ht_lost_found_notify(i2, 'Hotel A: we found your black jacket.'));
  begin perform public.ht_lost_found_notify(i1, 'again'); v := 'sent'; exception when others then v := sqlerrm; end;
  res := res || format('second message=%s (expect already_sent); ', v);
  begin perform public.ht_lost_found_notify(i3, 'x'); v := 'sent'; exception when others then v := sqlerrm; end;
  res := res || format('no stay=%s (expect no_guest); ', v);
  reset role;
  select string_agg(channel || ':' || to_addr || ':' || class || ':' || persona, ',' order by channel) into v from public.notifications where tenant_id = ta;
  res := res || format('rows=%s (expect sms:0911223344:transactional:customer,telegram:555123:transactional:customer); ', v);
  perform set_config('role', 'authenticated', true);

  perform public.ht_lost_found_close(i1, 'returned', 'Collected by the guest');
  begin perform public.ht_lost_found_close(i1, 'returned', null); v := 'closed'; exception when others then v := sqlerrm; end;
  res := res || format('close twice=%s (expect closed); ', v);
  begin perform public.ht_lost_found_close(i3, 'disposed', null); v := 'ok'; exception when others then v := sqlerrm; end;
  res := res || format('staff disposes=%s (expect not_permitted); ', v);
  perform set_config('request.jwt.claims', json_build_object('sub', uo, 'role', 'authenticated')::text, true);
  begin perform public.ht_lost_found_close(i3, 'disposed', null); v := 'ok'; exception when others then v := sqlerrm; end;
  res := res || format('owner disposes new item=%s (expect too_soon); ', v);
  reset role;
  update public.ht_lost_found set found_on = found_on - 31 where id = i3;
  perform set_config('role', 'authenticated', true);
  perform public.ht_lost_found_close(i3, 'disposed', 'Given to charity');
  select string_agg(status, ',' order by description) into v from public.ht_lost_found;
  res := res || format('statuses=%s (expect held,returned,disposed); ', v);

  perform set_config('request.jwt.claims', json_build_object('sub', ub, 'role', 'authenticated')::text, true);
  select count(*) into n from public.ht_lost_found;
  res := res || format('other hotel sees=%s (expect 0); ', n);
  begin perform public.ht_lost_found_close(i2, 'returned', null); v := 'closed'; exception when others then v := sqlerrm; end;
  res := res || format('other hotel closes=%s (expect not_found); ', v);
  perform set_config('role', 'anon', true);
  begin perform public.ht_lost_found_add(null, null, 'anon item'); v := 'added'; exception when others then v := 'denied'; end;
  res := res || format('anon=%s (expect denied)', v);
  raise exception 'RESULTS: %', res;
end $test$;
