-- ht_reverse_payment: a payment on a stay recorded by mistake (wrong room, wrong amount, twice) can be taken back.
-- A wrong extra charge could already be undone; a wrong payment could not, so the guest left with a wrong bill.
--
-- * Works like ht_reverse_charge: the payment stays, a second line with the same amount below zero takes it out again.
--   Everything that adds up ht_stay_payments (stay totals, check-out, daily report, night audit) is right by itself.
-- * With a reason and who did it. Owner and managers only. Once per payment. Only while the stay is open: after
--   check-out the bill is closed and what is owed is in the credit book.
-- * Counts on its own day by the payment's method; a day already closed stays as it was.
-- * ht_owner_summary: money is net of it (it adds the same lines); tx_count stays the number of payments taken, and
--   extra.cancelled_count / cancelled_total show the owner that it happened.

alter table public.ht_stay_payments
  add column reverses_id uuid unique references public.ht_stay_payments(id),
  add column reason text check (char_length(btrim(reason)) between 3 and 200),
  add column created_by uuid default auth.uid(),
  drop constraint ht_stay_payments_amount_check,
  add constraint ht_stay_payments_amount_check check (case when reverses_id is null then amount > 0 and reason is null else amount < 0 and reason is not null end),
  drop constraint ht_stay_payments_payment_id_key;
create unique index ht_stay_payments_payment_id_key on public.ht_stay_payments (payment_id) where reverses_id is null;

create function private.ht_reverse_payment(p_payment uuid, p_reason text)
returns uuid language plpgsql security definer set search_path = public, private as $$
declare v_tenant uuid := private.ht_require_tenant(); p ht_stay_payments%rowtype; v_status text; v_id uuid;
begin
  if private.current_app_role() not in ('owner', 'manager') then raise exception 'not_allowed' using errcode = '42501'; end if;
  if coalesce(char_length(btrim(p_reason)), 0) not between 3 and 200 then raise exception 'reason_required' using errcode = '22023'; end if;
  select * into p from ht_stay_payments where id = p_payment and tenant_id = v_tenant;
  if not found then raise exception 'payment_not_found' using errcode = 'P0002'; end if;
  if p.reverses_id is not null then raise exception 'bad_payment' using errcode = '22023'; end if;
  select status into v_status from ht_stays where id = p.stay_id and tenant_id = v_tenant for update;
  if v_status not in ('reserved', 'in_house') then raise exception 'bad_status'; end if;
  begin
    insert into ht_stay_payments (tenant_id, stay_id, payment_id, amount, reverses_id, reason, created_by)
    values (v_tenant, p.stay_id, p.payment_id, -p.amount, p.id, btrim(p_reason), auth.uid()) returning id into v_id;
  exception when unique_violation then raise exception 'already_reversed'; end;
  return v_id;
end $$;
create function public.ht_reverse_payment(p_payment uuid, p_reason text) returns uuid language sql security invoker set search_path = public, private as
$$ select private.ht_reverse_payment(p_payment, p_reason) $$;
revoke all on function private.ht_reverse_payment(uuid, text) from public, anon;
revoke all on function public.ht_reverse_payment(uuid, text) from public, anon;
grant execute on function private.ht_reverse_payment(uuid, text) to authenticated;
grant execute on function public.ht_reverse_payment(uuid, text) to authenticated;

create or replace view public.ht_owner_summary with (security_invoker = true) as
with bounds as (
  select x.d as day,
         (x.d::timestamp at time zone 'Africa/Addis_Ababa') as t0,
         ((x.d + 1)::timestamp at time zone 'Africa/Addis_Ababa') as t1
    from (select (now() at time zone 'Africa/Addis_Ababa')::date as d) x
)
select t.id as tenant_id,
       b.day,
       coalesce(p.n, 0)::integer as tx_count,
       coalesce(p.total, 0)::numeric(14,2) as sales_total,
       coalesce(p.cash, 0)::numeric(14,2) as cash_total,
       coalesce(co.left_owing, 0)::numeric(14,2) as credit_total,
       coalesce(o.owed, 0)::numeric(14,2) as owed_total,
       coalesce(s.arrivals_tomorrow, 0)::integer as attention_count,
       jsonb_build_object(
         'telebirr_total', coalesce(p.telebirr, 0)::numeric(14,2),
         'other_total', coalesce(p.other, 0)::numeric(14,2),
         'in_house', coalesce(s.in_house, 0),
         'rooms_in_service', coalesce(rm.n, 0),
         'arrivals_today', coalesce(s.arrivals_today, 0),
         'departures_today', coalesce(s.departures_today, 0),
         'checkins_today', coalesce(s.checkins_today, 0),
         'cancelled_count', coalesce(p.undone, 0),
         'cancelled_total', coalesce(p.undone_total, 0)::numeric(14,2)
       ) as extra
  from public.tenants t
 cross join bounds b
  left join lateral (
    select count(*) filter (where sp.reverses_id is null) as n,
           count(*) filter (where sp.reverses_id is not null) as undone,
           coalesce(-sum(sp.amount) filter (where sp.reverses_id is not null), 0) as undone_total,
           sum(sp.amount) as total,
           sum(sp.amount) filter (where pa.method = 'cash') as cash,
           sum(sp.amount) filter (where pa.method = 'telebirr') as telebirr,
           sum(sp.amount) filter (where pa.method is distinct from 'cash' and pa.method is distinct from 'telebirr') as other
      from public.ht_stay_payments sp
      left join public.payments pa on pa.tenant_id = sp.tenant_id and pa.id = sp.payment_id
     where sp.tenant_id = t.id and sp.created_at >= b.t0 and sp.created_at < b.t1
  ) p on true
  left join lateral (
    select sum(greatest(st.final_balance, 0)) as left_owing
      from public.ht_stays st
     where st.tenant_id = t.id and st.status = 'checked_out' and st.checked_out_at >= b.t0 and st.checked_out_at < b.t1
  ) co on true
  left join lateral (
    select count(*) filter (where st.status = 'in_house') as in_house,
           count(*) filter (where st.status = 'reserved' and st.check_in = b.day) as arrivals_today,
           count(*) filter (where st.status = 'reserved' and st.check_in = b.day + 1) as arrivals_tomorrow,
           count(*) filter (where st.status = 'in_house' and st.check_out = b.day) as departures_today,
           count(*) filter (where st.checked_in_at >= b.t0 and st.checked_in_at < b.t1) as checkins_today
      from public.ht_stays st
     where st.tenant_id = t.id
       and (st.status in ('in_house', 'reserved') or (st.checked_in_at >= b.t0 and st.checked_in_at < b.t1))
  ) s on true
  left join lateral (
    select count(*) as n from public.ht_rooms r where r.tenant_id = t.id and r.in_service
  ) rm on true
  left join lateral (
    select sum(cb.balance) filter (where cb.balance > 0) as owed
      from public.customer_balances cb
     where cb.tenant_id = t.id
  ) o on true
 where t.vertical = 'hotel';
