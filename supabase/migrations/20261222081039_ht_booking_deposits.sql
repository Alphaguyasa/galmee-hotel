-- Telebirr deposit to hold a reservation (manual confirmation, version 1).
-- Reception asks for a deposit on a reserved stay; the guest gets an SMS with the
-- amount, the hotel's own Telebirr number and a reference code. When reception
-- types the Telebirr transaction reference, the deposit becomes a normal payment
-- on the stay's folio (method telebirr). Unpaid deposits expire after the hotel's
-- deadline: the reservation is cancelled (the room is free again) and the guest
-- is told. Money never passes through Galmee: guest -> hotel's Telebirr.
-- Not in this migration (waits for decisions): forfeit after a no-show, refund.

alter table public.ht_sites
  add column telebirr_number text check (telebirr_number ~ '^\+?[0-9]{9,15}$'),
  add column telebirr_name text check (char_length(telebirr_name) between 2 and 60),
  add column deposit_amount numeric(12,2) check (deposit_amount > 0),
  add column deposit_hours int not null default 24 check (deposit_hours between 1 and 168);
-- anon reads ht_sites through column grants only, so these stay private.

create table public.ht_booking_deposits (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null default private.current_tenant() references public.tenants(id) on delete cascade,
  stay_id uuid not null,
  amount numeric(12,2) not null check (amount > 0),
  ref_code text not null check (ref_code ~ '^DEP-[A-Z0-9]{6}$'),
  status text not null default 'requested' check (status in ('requested','paid','expired','cancelled')),
  pay_txn_ref text check (char_length(pay_txn_ref) between 4 and 40),
  pay_link_url text check (char_length(pay_link_url) <= 300),
  expires_at timestamptz not null,
  payment_id uuid,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  decided_by uuid,
  decided_at timestamptz,
  unique (tenant_id, ref_code),
  unique (tenant_id, id),
  foreign key (tenant_id, stay_id) references public.ht_stays(tenant_id, id),
  check ((status = 'paid') = (payment_id is not null))
);
create unique index ht_booking_deposits_open_idx on public.ht_booking_deposits (tenant_id, stay_id) where status = 'requested';
create index ht_booking_deposits_stay_idx on public.ht_booking_deposits (tenant_id, stay_id);
create index ht_booking_deposits_due_idx on public.ht_booking_deposits (expires_at) where status = 'requested';

alter table public.ht_booking_deposits enable row level security;
revoke all on public.ht_booking_deposits from anon;
revoke insert, update, delete, truncate on public.ht_booking_deposits from authenticated;
create policy ht_booking_deposits_sel on public.ht_booking_deposits for select to authenticated
  using (tenant_id = (select private.current_tenant()));

-- Birr amount as the guest reads it: no decimals when whole.
create function private.ht_birr(p numeric) returns text
language sql immutable set search_path = '' as $$
  select case when p = trunc(p) then to_char(p, 'FM999G999G990') else to_char(p, 'FM999G999G990D00') end
$$;
revoke all on function private.ht_birr(numeric) from public, anon, authenticated;

-- Ask the guest of a reserved stay for a deposit. Any staff role. Returns the deposit id.
create function private.ht_request_deposit(p_stay uuid, p_amount numeric)
returns uuid language plpgsql security definer set search_path = public, private as $$
declare
  v_tenant uuid := private.ht_require_tenant();
  v ht_stays%rowtype;
  s ht_sites%rowtype;
  v_phone text;
  v_lang text;
  v_hotel text;
  v_amount numeric;
  v_ref text;
  v_id uuid;
  v_until timestamptz;
  v_until_text text;
begin
  select * into v from ht_stays where id = p_stay and tenant_id = v_tenant for update;
  if not found then raise exception 'stay_not_found'; end if;
  if v.status <> 'reserved' then raise exception 'bad_status'; end if;
  select * into s from ht_sites where tenant_id = v_tenant;
  if s.telebirr_number is null then raise exception 'no_telebirr'; end if;
  select nullif(btrim(phone), '') into v_phone from customers where id = v.customer_id;
  if v_phone is null then raise exception 'no_phone'; end if;
  if exists (select 1 from ht_booking_deposits where tenant_id = v_tenant and stay_id = p_stay and status = 'paid') then
    raise exception 'deposit_paid';
  end if;

  v_amount := round(coalesce(p_amount, s.deposit_amount, v.nightly_rate), 2);
  if v_amount is null or v_amount <= 0 then raise exception 'bad_amount'; end if;
  v_until := now() + make_interval(hours => s.deposit_hours);

  for i in 1..5 loop
    v_ref := 'DEP-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
    begin
      insert into ht_booking_deposits(tenant_id, stay_id, amount, ref_code, expires_at)
      values (v_tenant, p_stay, v_amount, v_ref, v_until) returning id into v_id;
      exit;
    exception when unique_violation then
      if exists (select 1 from ht_booking_deposits where tenant_id = v_tenant and stay_id = p_stay and status = 'requested') then
        raise exception 'deposit_open';
      end if;
      if i = 5 then raise; end if;
    end;
  end loop;

  select coalesce(t.default_lang, 'am'), coalesce(nullif(btrim(s.display_name), ''), t.name)
    into v_lang, v_hotel from tenants t where t.id = v_tenant;
  v_until_text := private.ht_eth_date((v_until at time zone 'Africa/Addis_Ababa')::date, v_lang)
    || ' ' || to_char(v_until at time zone 'Africa/Addis_Ababa', 'HH24:MI');

  insert into notifications(tenant_id, channel, to_addr, body, class, persona)
  values (v_tenant, 'sms', v_phone, case v_lang
    when 'om' then v_hotel || ': kutaa keessan ' || private.ht_eth_date(v.check_in, v_lang) || ' irraa jalqabee qabachuuf, qarshii '
      || private.ht_birr(v_amount) || ' Telebirriin gara ' || s.telebirr_number || coalesce(' (' || s.telebirr_name || ')', '')
      || ' ergaa. Lakk. wabii: ' || v_ref || '. Hanga ' || v_until_text || '.'
    when 'en' then v_hotel || ': to hold your room from ' || private.ht_eth_date(v.check_in, v_lang) || ', send '
      || private.ht_birr(v_amount) || ' birr by Telebirr to ' || s.telebirr_number || coalesce(' (' || s.telebirr_name || ')', '')
      || '. Reference: ' || v_ref || '. By ' || v_until_text || '.'
    else v_hotel || '፡ ከ' || private.ht_eth_date(v.check_in, v_lang) || ' ጀምሮ ክፍልዎን ለመያዝ ' || private.ht_birr(v_amount)
      || ' ብር በቴሌብር ወደ ' || s.telebirr_number || coalesce(' (' || s.telebirr_name || ')', '')
      || ' ይላኩ። ማጣቀሻ፡ ' || v_ref || '። እስከ ' || v_until_text || ' ድረስ።'
  end, 'money', 'customer');
  return v_id;
end $$;

-- Reception saw the money arrive: record it on the folio. Safe to tap twice.
create function private.ht_confirm_deposit(p_deposit uuid, p_txn_ref text)
returns uuid language plpgsql security definer set search_path = public, private as $$
declare
  v_tenant uuid := private.ht_require_tenant();
  d ht_booking_deposits%rowtype;
  v ht_stays%rowtype;
  v_txn text := upper(btrim(coalesce(p_txn_ref, '')));
  v_pay uuid;
  v_phone text;
  v_lang text;
  v_hotel text;
begin
  select * into d from ht_booking_deposits where id = p_deposit and tenant_id = v_tenant for update;
  if not found then raise exception 'deposit_not_found'; end if;
  if d.status = 'paid' then return d.payment_id; end if;
  if d.status <> 'requested' then raise exception 'already_decided'; end if;
  if char_length(v_txn) not between 4 and 40 then raise exception 'txn_ref_required'; end if;

  v_pay := private.ht_pay_stay(d.stay_id, d.amount, 'telebirr', v_txn || ' ' || d.ref_code, md5('ht_deposit:' || d.id)::uuid);
  update ht_booking_deposits
     set status = 'paid', payment_id = v_pay, pay_txn_ref = v_txn, decided_by = auth.uid(), decided_at = now()
   where id = d.id;

  select * into v from ht_stays where id = d.stay_id and tenant_id = v_tenant;
  select nullif(btrim(phone), '') into v_phone from customers where id = v.customer_id;
  select coalesce(t.default_lang, 'am'), coalesce(nullif(btrim(s.display_name), ''), t.name)
    into v_lang, v_hotel from tenants t left join ht_sites s on s.tenant_id = t.id where t.id = v_tenant;
  if v_phone is not null then
    insert into notifications(tenant_id, channel, to_addr, body, class, persona)
    values (v_tenant, 'sms', v_phone, case v_lang
      when 'om' then v_hotel || ': qarshii ' || private.ht_birr(d.amount) || ' argameera (' || d.ref_code || '). Kutaan keessan '
        || private.ht_eth_date(v.check_in, v_lang) || ' hanga ' || private.ht_eth_date(v.check_out, v_lang) || ' isiniif qabameera. Ergaa kana simannaa irratti agarsiisaa.'
      when 'en' then v_hotel || ': ' || private.ht_birr(d.amount) || ' birr received (' || d.ref_code || '). Your room is held from '
        || private.ht_eth_date(v.check_in, v_lang) || ' to ' || private.ht_eth_date(v.check_out, v_lang) || '. Show this message at the desk.'
      else v_hotel || '፡ ' || private.ht_birr(d.amount) || ' ብር ደርሶናል (' || d.ref_code || ')። ክፍልዎ ከ'
        || private.ht_eth_date(v.check_in, v_lang) || ' እስከ ' || private.ht_eth_date(v.check_out, v_lang) || ' ተይዞልዎታል። ይህን መልእክት በእንግዳ መቀበያ ያሳዩ።'
    end, 'transactional', 'customer');
  end if;
  return v_pay;
end $$;

-- Reception withdraws an unpaid request (guest called, plans changed). The stay stays as it is.
create function private.ht_cancel_deposit(p_deposit uuid)
returns void language plpgsql security definer set search_path = public, private as $$
declare v_tenant uuid := private.ht_require_tenant(); d ht_booking_deposits%rowtype;
begin
  select * into d from ht_booking_deposits where id = p_deposit and tenant_id = v_tenant for update;
  if not found then raise exception 'deposit_not_found'; end if;
  if d.status = 'cancelled' then return; end if;
  if d.status <> 'requested' then raise exception 'already_decided'; end if;
  update ht_booking_deposits set status = 'cancelled', decided_by = auth.uid(), decided_at = now() where id = d.id;
end $$;

-- Ops job: unpaid deposits past their deadline expire, the reservation is cancelled
-- (room free again) and the guest is told. Paid ones are never touched. Safe to run twice.
create function private.ht_expire_deposits(p_now timestamptz default now())
returns int language plpgsql security definer set search_path = public, private as $$
declare
  d record;
  v_n int := 0;
  v_lang text;
  v_hotel text;
begin
  for d in
    select bd.id, bd.tenant_id, bd.stay_id, bd.ref_code, st.status as stay_status, st.booking_id, st.check_in,
           nullif(btrim(c.phone), '') as phone
      from ht_booking_deposits bd
      join ht_stays st on st.tenant_id = bd.tenant_id and st.id = bd.stay_id
      join customers c on c.id = st.customer_id
     where bd.status = 'requested' and bd.expires_at <= p_now
     order by bd.expires_at
     for update of bd, st skip locked
  loop
    update ht_booking_deposits set status = 'expired', decided_at = p_now where id = d.id;
    v_n := v_n + 1;
    continue when d.stay_status <> 'reserved';
    update ht_stays set status = 'cancelled' where id = d.stay_id and tenant_id = d.tenant_id;
    update bookings set status = 'cancelled' where id = d.booking_id and tenant_id = d.tenant_id;
    continue when d.phone is null;
    select coalesce(t.default_lang, 'am'), coalesce(nullif(btrim(s.display_name), ''), t.name)
      into v_lang, v_hotel from tenants t left join ht_sites s on s.tenant_id = t.id where t.id = d.tenant_id;
    insert into notifications(tenant_id, channel, to_addr, body, class, persona)
    values (d.tenant_id, 'sms', d.phone, case v_lang
      when 'om' then v_hotel || ': qarshiin qabannaa (' || d.ref_code || ') yeroon hin dhufne, kanaaf kutaan '
        || private.ht_eth_date(d.check_in, v_lang) || ' gad lakkifameera. Irra deebiin qabachuuf nu bilbilaa.'
      when 'en' then v_hotel || ': the deposit (' || d.ref_code || ') did not arrive in time, so the room for '
        || private.ht_eth_date(d.check_in, v_lang) || ' has been released. Call us to book again.'
      else v_hotel || '፡ ቅድመ ክፍያው (' || d.ref_code || ') በጊዜው ስላልደረሰ ለ' || private.ht_eth_date(d.check_in, v_lang)
        || ' የተያዘው ክፍል ተለቋል። እንደገና ለማስያዝ ይደውሉልን።'
    end, 'transactional', 'customer');
  end loop;
  return v_n;
end $$;

revoke all on function private.ht_request_deposit(uuid, numeric) from public, anon;
revoke all on function private.ht_confirm_deposit(uuid, text) from public, anon;
revoke all on function private.ht_cancel_deposit(uuid) from public, anon;
grant execute on function private.ht_request_deposit(uuid, numeric) to authenticated;
grant execute on function private.ht_confirm_deposit(uuid, text) to authenticated;
grant execute on function private.ht_cancel_deposit(uuid) to authenticated;
revoke all on function private.ht_expire_deposits(timestamptz) from public, anon, authenticated;

create function public.ht_request_deposit(p_stay uuid, p_amount numeric default null)
returns uuid language sql security invoker set search_path = public, private as $$ select private.ht_request_deposit(p_stay, p_amount) $$;
create function public.ht_confirm_deposit(p_deposit uuid, p_txn_ref text)
returns uuid language sql security invoker set search_path = public, private as $$ select private.ht_confirm_deposit(p_deposit, p_txn_ref) $$;
create function public.ht_cancel_deposit(p_deposit uuid)
returns void language sql security invoker set search_path = public, private as $$ select private.ht_cancel_deposit(p_deposit) $$;
revoke all on function public.ht_request_deposit(uuid, numeric) from public, anon;
revoke all on function public.ht_confirm_deposit(uuid, text) from public, anon;
revoke all on function public.ht_cancel_deposit(uuid) from public, anon;
grant execute on function public.ht_request_deposit(uuid, numeric) to authenticated;
grant execute on function public.ht_confirm_deposit(uuid, text) to authenticated;
grant execute on function public.ht_cancel_deposit(uuid) to authenticated;

-- Every 30 minutes.
select cron.schedule('ht-expire-deposits', '*/30 * * * *', 'select private.ht_expire_deposits()');
