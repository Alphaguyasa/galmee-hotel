-- ht_house: what every guest asks for at the desk: the Wi-Fi name and password, breakfast, when to leave the room, and
-- anything else the house wants said. One row per hotel. The app writes it into the welcome text and the room card.
--
-- It is a table of its own and not columns on ht_sites, because a published ht_sites row can be read by anybody.
-- Everyone who works in the hotel reads it; the owner and managers write it. No delete: an empty field says nothing.

create table public.ht_house (
  tenant_id uuid primary key default private.current_tenant() references public.tenants(id) on delete cascade,
  wifi_name text check (char_length(wifi_name) between 1 and 32),
  wifi_password text check (char_length(wifi_password) between 1 and 63),
  breakfast text check (char_length(breakfast) between 1 and 80),
  leave_by text check (char_length(leave_by) between 1 and 40),
  notes text check (char_length(notes) between 1 and 400),
  updated_at timestamptz not null default now(),
  check (wifi_password is null or wifi_name is not null)
);

alter table public.ht_house enable row level security;
revoke all on public.ht_house from anon, authenticated;
grant select on public.ht_house to authenticated;
grant insert (tenant_id, wifi_name, wifi_password, breakfast, leave_by, notes, updated_at), update (tenant_id, wifi_name, wifi_password, breakfast, leave_by, notes, updated_at) on public.ht_house to authenticated;
create policy ht_house_sel on public.ht_house for select to authenticated using (tenant_id = (select private.current_tenant()));
create policy ht_house_ins on public.ht_house for insert to authenticated
  with check (tenant_id = (select private.current_tenant()) and (select private.current_app_role()) in ('owner', 'manager'));
create policy ht_house_upd on public.ht_house for update to authenticated
  using (tenant_id = (select private.current_tenant()) and (select private.current_app_role()) in ('owner', 'manager'))
  with check (tenant_id = (select private.current_tenant()));

-- The read-only rules of an unpaid hotel cover the new table too.
do $$ begin
  if to_regprocedure('private.apply_write_locks()') is not null then perform private.apply_write_locks(); end if;
  if to_regprocedure('private.apply_hold_policies()') is not null then perform private.apply_hold_policies(); end if;
end $$;
