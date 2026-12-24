-- ht_reopen_stay: a guest checked out by mistake (the wrong room picked, or he stays another night) is in the house again.
-- Until now a check-out was final: the room was free for the next guest, the bill closed, and nothing could put it right.
--
-- * Owner and managers, with a reason, on the day of the check-out only. Later the nights cannot be told apart any more.
-- * The room is his again. When somebody else has it by now the answer is room_taken: nothing changes.
-- * Payments and charges stay on the stay; a wrong one can then be taken back as always. What he left on credit is taken
--   off again: the credit book gets a second line for the same amount.
-- * He is due to leave today, or tomorrow when he came today; the desk sets the right day with "change the stay".
-- * ht_stay_reopens keeps the closed bill, the reason, who and when.

create table public.ht_stay_reopens (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  stay_id uuid not null references public.ht_stays(id) on delete cascade,
  room_total numeric(12,2) not null,
  charges_total numeric(12,2) not null,
  paid_total numeric(12,2) not null,
  balance numeric(12,2) not null,
  checked_out_at timestamptz not null,
  reason text not null check (char_length(reason) between 3 and 200),
  created_by uuid not null,
  created_by_name text,
  created_at timestamptz not null default now()
);
create index ht_stay_reopens_stay_idx on public.ht_stay_reopens (stay_id, created_at);
create index ht_stay_reopens_tenant_idx on public.ht_stay_reopens (tenant_id, created_at);

alter table public.ht_stay_reopens enable row level security;
revoke all on public.ht_stay_reopens from anon, authenticated;
grant select on public.ht_stay_reopens to authenticated;
create policy ht_stay_reopens_sel on public.ht_stay_reopens for select to authenticated using (tenant_id = (select private.current_tenant()));

create function private.ht_reopen_stay(p_stay uuid, p_reason text)
returns void language plpgsql security definer set search_path = public, private as $$
declare
  v_tenant uuid := private.ht_require_tenant();
  v_today date := private.ht_today();
  v_reason text := btrim(regexp_replace(coalesce(p_reason, ''), '\s+', ' ', 'g'));
  v ht_stays%rowtype;
  v_out date;
  v_id uuid;
begin
  if private.current_app_role() is null or private.current_app_role() not in ('owner', 'manager') then raise exception 'not_allowed' using errcode = '42501'; end if;
  if char_length(v_reason) not between 3 and 200 then raise exception 'reason_required' using errcode = '22023'; end if;
  select * into v from ht_stays where id = p_stay and tenant_id = v_tenant for update;
  if not found then raise exception 'stay_not_found'; end if;
  if v.status <> 'checked_out' then raise exception 'bad_status'; end if;
  if (v.checked_out_at at time zone 'Africa/Addis_Ababa')::date <> v_today then raise exception 'too_late'; end if;

  v_out := greatest(v_today, v.check_in + 1);
  begin
    -- A guest who changed rooms today has a booking that starts at noon today: it needs an end after that.
    update bookings
       set status = 'checked_in',
           ends_at = greatest(private.ht_noon(v_out), starts_at + interval '1 minute')
     where id = v.booking_id and tenant_id = v_tenant;
  exception when exclusion_violation then raise exception 'room_taken'; end;

  insert into ht_stay_reopens (tenant_id, stay_id, room_total, charges_total, paid_total, balance, checked_out_at, reason, created_by, created_by_name)
  values (v_tenant, p_stay, v.final_room_total, v.final_charges_total, v.final_paid_total, v.final_balance, v.checked_out_at, v_reason, auth.uid(),
          (select p.full_name from profiles p where p.user_id = auth.uid()))
  returning id into v_id;
  if v.final_balance > 0 then
    insert into credit_ledger (tenant_id, customer_id, type, amount, note, ref_table, ref_id)
    values (v_tenant, v.customer_id, 'repayment', v.final_balance, v_reason, 'ht_stay_reopens', v_id);
  end if;
  update ht_stays
     set status = 'in_house', checked_out_at = null, check_out = v_out,
         final_room_total = null, final_charges_total = null, final_paid_total = null, final_balance = null
   where id = p_stay;
end $$;
create function public.ht_reopen_stay(p_stay uuid, p_reason text) returns void language sql security invoker set search_path = public, private as
$$ select private.ht_reopen_stay(p_stay, p_reason) $$;
revoke all on function private.ht_reopen_stay(uuid, text) from public, anon;
revoke all on function public.ht_reopen_stay(uuid, text) from public, anon;
grant execute on function private.ht_reopen_stay(uuid, text) to authenticated;
grant execute on function public.ht_reopen_stay(uuid, text) to authenticated;

do $$
begin
  if to_regprocedure('private.apply_write_locks()') is not null then perform private.apply_write_locks(); end if;
  if to_regprocedure('private.apply_hold_policies()') is not null then perform private.apply_hold_policies(); end if;
end $$;
