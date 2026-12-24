-- Two small things reception needs, both new; no existing table or function changes.
--
-- 1. ht_waitlist: people who asked for days on which the house is full. The app shows whose days have a free room now.
--    Everybody at the hotel reads it, adds to it and closes a line (booked, or no longer needed). Lines are never edited or
--    deleted. The public never sees it.
-- 2. ht_set_people(stay, adults, children): one more person than booked. The number stands on the breakfast list, the desk
--    list and the registration card, and could only be changed by cancelling the stay. It changes no money.

create table public.ht_waitlist (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null default private.current_tenant() references public.tenants(id) on delete cascade,
  guest_name text not null check (char_length(btrim(guest_name)) between 2 and 120),
  guest_phone text check (char_length(guest_phone) between 5 and 20),
  room_type_id uuid,
  check_in date not null,
  check_out date not null,
  adults int not null default 1 check (adults between 1 and 20),
  note text check (char_length(note) between 1 and 200),
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  closed_as text check (closed_as in ('booked', 'gone')),
  closed_at timestamptz,
  closed_by uuid,
  check (check_out > check_in and check_out <= check_in + 60),
  check ((closed_as is null) = (closed_at is null)),
  foreign key (tenant_id, room_type_id) references public.ht_room_types(tenant_id, id) on delete set null (room_type_id)
);
create index ht_waitlist_open_idx on public.ht_waitlist (tenant_id, check_in) where closed_at is null;
create index ht_waitlist_type_idx on public.ht_waitlist (tenant_id, room_type_id);

alter table public.ht_waitlist enable row level security;
revoke all on public.ht_waitlist from anon, authenticated;
grant select on public.ht_waitlist to authenticated;
grant insert (guest_name, guest_phone, room_type_id, check_in, check_out, adults, note) on public.ht_waitlist to authenticated;
create policy ht_waitlist_sel on public.ht_waitlist for select to authenticated using (tenant_id = (select private.current_tenant()));
create policy ht_waitlist_ins on public.ht_waitlist for insert to authenticated with check (tenant_id = (select private.current_tenant()));

create function private.ht_waitlist_close(p_id uuid, p_as text)
returns void language plpgsql security definer set search_path = public, private as $$
declare v_tenant uuid := private.ht_require_tenant();
begin
  if p_as is null or p_as not in ('booked', 'gone') then raise exception 'bad_status'; end if;
  -- Closing twice leaves the first answer: two people at the desk may tap the same line.
  update ht_waitlist set closed_as = p_as, closed_at = now(), closed_by = auth.uid() where id = p_id and tenant_id = v_tenant and closed_at is null;
  if not found and not exists (select 1 from ht_waitlist where id = p_id and tenant_id = v_tenant) then raise exception 'request_not_found'; end if;
end $$;
revoke all on function private.ht_waitlist_close(uuid, text) from public, anon;
grant execute on function private.ht_waitlist_close(uuid, text) to authenticated;
create function public.ht_waitlist_close(p_id uuid, p_as text)
returns void language sql security invoker set search_path = public, private as $$ select private.ht_waitlist_close(p_id, p_as) $$;
revoke all on function public.ht_waitlist_close(uuid, text) from public, anon;
grant execute on function public.ht_waitlist_close(uuid, text) to authenticated;

create function private.ht_set_people(p_stay uuid, p_adults int, p_children int)
returns void language plpgsql security definer set search_path = public, private as $$
declare v_tenant uuid := private.ht_require_tenant(); v_status text;
begin
  if p_adults is null or p_children is null or p_adults not between 1 and 20 or p_children not between 0 and 20 then raise exception 'bad_people'; end if;
  select status into v_status from ht_stays where id = p_stay and tenant_id = v_tenant for update;
  if not found then raise exception 'stay_not_found'; end if;
  if v_status not in ('reserved', 'in_house') then raise exception 'bad_status'; end if;
  update ht_stays set adults = p_adults, children = p_children where id = p_stay;
end $$;
revoke all on function private.ht_set_people(uuid, int, int) from public, anon;
grant execute on function private.ht_set_people(uuid, int, int) to authenticated;
create function public.ht_set_people(p_stay uuid, p_adults int, p_children int)
returns void language sql security invoker set search_path = public, private as $$ select private.ht_set_people(p_stay, p_adults, p_children) $$;
revoke all on function public.ht_set_people(uuid, int, int) from public, anon;
grant execute on function public.ht_set_people(uuid, int, int) to authenticated;

-- The read-only rules of an unpaid hotel cover the new table too.
do $$ begin
  if to_regprocedure('private.apply_write_locks()') is not null then perform private.apply_write_locks(); end if;
  if to_regprocedure('private.apply_hold_policies()') is not null then perform private.apply_hold_policies(); end if;
end $$;
