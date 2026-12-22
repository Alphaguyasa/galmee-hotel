-- ht_change_stay: change a stay without cancelling it (ROADMAP "Longer or shorter stay, and move a guest to
-- another room"). Today a guest who stays one more night, or whose room has a broken shower, can only be
-- cancelled and typed in again.
--
-- ht_change_stay(stay, check_in?, check_out?, room?, nightly_rate?): only what is given changes.
--   * reserved: any of the four. Expected arrival cannot be moved to the past.
--   * in the room: check-out (not before today) and room; the arrival day is history.
--   * The room must be free (core `bookings` exclusion constraint) and in service, else room_taken / room_out_of_service.
--   * Rate: owner or manager only, and it is the rate of the WHOLE stay (a folio is nights x one rate).
--     A room move keeps the agreed rate unless a new one is given.
--   * Moving a guest who already slept in the old room: the old booking ends today at noon and is done, a new booking
--     starts there for the new room, so the old room is free from today and each night keeps the room it was slept in.
--     The old room is marked dirty.
-- Every change is written to ht_stay_changes (who, when, from what to what). Read-only for the hotel's people.
--
-- ht_check_out is replaced with one difference: a guest moved today and leaving today slept no night in the new
-- room, so that booking is cancelled instead of ended before it starts (bookings_check).
-- No core object is changed.

create table public.ht_stay_changes (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null default private.current_tenant() references public.tenants(id) on delete cascade,
  stay_id uuid not null,
  changed_by uuid default auth.uid(),
  changed_at timestamptz not null default now(),
  old_check_in date not null, new_check_in date not null,
  old_check_out date not null, new_check_out date not null,
  old_room_id uuid not null, new_room_id uuid not null,
  old_rate numeric(12,2) not null, new_rate numeric(12,2) not null,
  foreign key (tenant_id, stay_id) references public.ht_stays(tenant_id, id) on delete cascade,
  foreign key (tenant_id, old_room_id) references public.ht_rooms(tenant_id, id),
  foreign key (tenant_id, new_room_id) references public.ht_rooms(tenant_id, id)
);
create index ht_stay_changes_stay_idx on public.ht_stay_changes (tenant_id, stay_id, changed_at);
create index ht_stay_changes_old_room_idx on public.ht_stay_changes (tenant_id, old_room_id);
create index ht_stay_changes_new_room_idx on public.ht_stay_changes (tenant_id, new_room_id);
alter table public.ht_stay_changes enable row level security;
revoke all on public.ht_stay_changes from anon;
revoke insert, update, delete, truncate, references, trigger on public.ht_stay_changes from authenticated;
grant select on public.ht_stay_changes to authenticated;
create policy ht_stay_changes_sel on public.ht_stay_changes for select to authenticated
  using (tenant_id = (select private.current_tenant()));

create function private.ht_change_stay(p_stay uuid, p_check_in date, p_check_out date, p_room uuid, p_nightly_rate numeric)
returns void language plpgsql security definer set search_path = public, private as $$
declare
  v_tenant uuid := private.ht_require_tenant();
  v_today date := private.ht_today();
  v ht_stays%rowtype;
  v_room ht_rooms%rowtype;
  b bookings%rowtype;
  v_in date;
  v_out date;
  v_new_room uuid;
  v_rate numeric(12,2);
  v_new_booking uuid;
begin
  select * into v from ht_stays where id = p_stay and tenant_id = v_tenant for update;
  if not found then raise exception 'stay_not_found'; end if;
  if v.status not in ('reserved','in_house') then raise exception 'bad_status'; end if;

  v_in := coalesce(p_check_in, v.check_in);
  v_out := coalesce(p_check_out, v.check_out);
  v_new_room := coalesce(p_room, v.room_id);
  v_rate := coalesce(round(p_nightly_rate, 2), v.nightly_rate);

  if v_in <> v.check_in and (v.status = 'in_house' or v_in < v_today) then raise exception 'bad_dates'; end if;
  if v_out <= v_in or v_out > v_in + 366 then raise exception 'bad_dates'; end if;
  if v_out <> v.check_out and v_out < v_today then raise exception 'bad_dates'; end if;
  if v_rate <> v.nightly_rate then
    if private.current_app_role() not in ('owner','manager') then raise exception 'rate_override_not_allowed'; end if;
    if v_rate < 0 then raise exception 'bad_rate'; end if;
  end if;
  if v_new_room <> v.room_id then
    select * into v_room from ht_rooms where id = v_new_room and tenant_id = v_tenant for share;
    if not found then raise exception 'room_not_found'; end if;
    if not v_room.in_service then raise exception 'room_out_of_service'; end if;
    -- A guest who should have left has to be given a new check-out first (or together with the move).
    if v.status = 'in_house' and v_out <= v_today then raise exception 'bad_dates'; end if;
  end if;
  if v_in = v.check_in and v_out = v.check_out and v_new_room = v.room_id and v_rate = v.nightly_rate then return; end if;

  select * into b from bookings where id = v.booking_id and tenant_id = v_tenant for update;
  begin
    if v_new_room <> v.room_id and v.status = 'in_house' and b.starts_at < private.ht_noon(v_today) then
      update bookings set status = 'done', ends_at = private.ht_noon(v_today) where id = b.id;
      insert into bookings(tenant_id, resource_type, resource_id, customer_id, starts_at, ends_at, status)
      values (v_tenant, 'room', v_new_room, v.customer_id, private.ht_noon(v_today), private.ht_noon(v_out), 'checked_in')
      returning id into v_new_booking;
    else
      update bookings
         set resource_id = v_new_room,
             -- After a move the current booking starts later than the stay: keep its start.
             starts_at = case when v.status = 'reserved' then private.ht_noon(v_in) else starts_at end,
             ends_at = greatest(private.ht_noon(v_out), (case when v.status = 'reserved' then private.ht_noon(v_in) else starts_at end) + interval '1 minute')
       where id = b.id;
    end if;
  exception when exclusion_violation then
    raise exception 'room_taken';
  end;

  update ht_stays
     set check_in = v_in, check_out = v_out, room_id = v_new_room, nightly_rate = v_rate,
         booking_id = coalesce(v_new_booking, booking_id)
   where id = p_stay;
  if v_new_room <> v.room_id and v.status = 'in_house' then
    update ht_rooms set housekeeping = 'dirty' where id = v.room_id and tenant_id = v_tenant;
  end if;
  insert into ht_stay_changes(tenant_id, stay_id, old_check_in, new_check_in, old_check_out, new_check_out, old_room_id, new_room_id, old_rate, new_rate)
  values (v_tenant, p_stay, v.check_in, v_in, v.check_out, v_out, v.room_id, v_new_room, v.nightly_rate, v_rate);
end $$;
revoke all on function private.ht_change_stay(uuid, date, date, uuid, numeric) from public, anon;
grant execute on function private.ht_change_stay(uuid, date, date, uuid, numeric) to authenticated;

create function public.ht_change_stay(p_stay uuid, p_check_in date default null, p_check_out date default null, p_room uuid default null, p_nightly_rate numeric default null)
returns void language sql security invoker set search_path = public, private as $$
  select private.ht_change_stay(p_stay, p_check_in, p_check_out, p_room, p_nightly_rate)
$$;
revoke all on function public.ht_change_stay(uuid, date, date, uuid, numeric) from public, anon;
grant execute on function public.ht_change_stay(uuid, date, date, uuid, numeric) to authenticated;

create or replace function private.ht_check_out(p_stay uuid, p_amount numeric, p_method pay_method, p_reference text, p_leave_balance boolean)
returns jsonb language plpgsql security definer set search_path = public, private as $$
declare
  v_tenant uuid := private.ht_require_tenant();
  v ht_stays%rowtype;
  t record;
  v_pay uuid;
  v_paid numeric;
  v_balance numeric;
  v_end date;
begin
  select * into v from ht_stays where id = p_stay and tenant_id = v_tenant for update;
  if not found then raise exception 'stay_not_found'; end if;
  if v.status = 'checked_out' then
    return jsonb_build_object('room_total', v.final_room_total, 'charges_total', v.final_charges_total,
                              'paid_total', v.final_paid_total, 'balance', v.final_balance);
  end if;
  if v.status <> 'in_house' then raise exception 'bad_status'; end if;
  if p_amount is not null and p_amount < 0 then raise exception 'bad_amount'; end if;

  select * into t from private.ht_stay_totals(p_stay);
  if coalesce(p_amount,0) > greatest(t.balance, 0) then raise exception 'overpayment'; end if;

  if coalesce(p_amount,0) > 0 then
    insert into payments(tenant_id, customer_id, amount, method, reference, ref_table, ref_id)
    values (v_tenant, v.customer_id, p_amount, coalesce(p_method,'cash'), p_reference, 'ht_stays', p_stay) returning id into v_pay;
    insert into ht_stay_payments(tenant_id, stay_id, payment_id, amount) values (v_tenant, p_stay, v_pay, p_amount);
  end if;
  v_paid := t.paid_total + coalesce(p_amount,0);
  v_balance := t.room_total + t.charges_total - v_paid;

  if v_balance > 0 then
    if not coalesce(p_leave_balance,false) then raise exception 'balance_due'; end if;
    if private.current_app_role() not in ('owner','manager') then raise exception 'not_allowed' using errcode = '42501'; end if;
    insert into credit_ledger(tenant_id, customer_id, type, amount, ref_table, ref_id)
    values (v_tenant, v.customer_id, 'debt', v_balance, 'ht_stays', p_stay);
  end if;

  v_end := v.check_in + t.nights;
  begin
    -- A guest moved to this room today (ht_change_stay) and leaving today slept no night in it: that booking is dropped,
    -- so it neither ends before it starts nor keeps the room from the next guest.
    update bookings
       set status = case when private.ht_noon(v_end) <= starts_at then 'cancelled' else 'done' end,
           ends_at = case when private.ht_noon(v_end) <= starts_at then ends_at else private.ht_noon(v_end) end
     where id = v.booking_id and tenant_id = v_tenant;
  exception when exclusion_violation then raise exception 'room_taken'; end;

  update ht_stays set status = 'checked_out', checked_out_at = now(), check_out = v_end,
         final_room_total = t.room_total, final_charges_total = t.charges_total, final_paid_total = v_paid, final_balance = v_balance
   where id = p_stay;
  update ht_rooms set housekeeping = 'dirty' where id = v.room_id and tenant_id = v_tenant;

  return jsonb_build_object('room_total', t.room_total, 'charges_total', t.charges_total, 'paid_total', v_paid, 'balance', v_balance);
end $$;
