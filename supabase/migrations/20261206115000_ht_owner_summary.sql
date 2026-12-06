-- ht_owner_summary: the hotel's row of the owner-summary contract (E3 step 11), read by the Telegram bot's /today
-- and /owed. One row per hotel tenant the caller can see (security_invoker), for today in Africa/Addis_Ababa.
--   tx_count / sales_total = stay payments taken today and their total
--   cash_total             = of which cash (method from the core payment row)
--   credit_total           = balances guests left owing at check-out today (posted as customer debt)
--   owed_total             = all customer debt (customer_balances), same as the credit screen
--   attention_count        = arrivals tomorrow (reserved stays starting tomorrow)
--   extra                  = telebirr_total, other_total, in_house, rooms_in_service, arrivals_today,
--                            departures_today, checkins_today
-- Figures only: no guest names, phones or ID details cross this view.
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
         'checkins_today', coalesce(s.checkins_today, 0)
       ) as extra
  from public.tenants t
 cross join bounds b
  left join lateral (
    select count(*) as n,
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

revoke all on public.ht_owner_summary from public, anon, authenticated;
grant select on public.ht_owner_summary to authenticated, service_role;
