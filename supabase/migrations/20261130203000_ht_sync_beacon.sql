-- Offline queue sync beacon for Galmee Hotel (kit template shared/galmee/kit/offline/sync_beacon_template.sql, prefix ht).
-- Each reception phone reports how many queued payments/charges it still holds; owners and managers see the total.
create table if not exists public.ht_sync_beacons (
  tenant_id uuid not null default private.current_tenant() references public.tenants(id) on delete cascade,
  device_id text not null check (device_id ~ '^[A-Za-z0-9_-]{8,64}$'),
  pending int not null default 0 check (pending between 0 and 100000),
  dead int not null default 0 check (dead between 0 and 100000),
  oldest_pending_at timestamptz,
  reported_by uuid,
  last_seen_at timestamptz not null default now(),
  primary key (tenant_id, device_id)
);
alter table public.ht_sync_beacons enable row level security;
revoke insert, update, delete, truncate on public.ht_sync_beacons from anon, authenticated;
grant select on public.ht_sync_beacons to authenticated;
drop policy if exists ht_sync_beacons_read on public.ht_sync_beacons;
create policy ht_sync_beacons_read on public.ht_sync_beacons for select to authenticated
  using (tenant_id = (select private.current_tenant()) and (select private.current_app_role())::text in ('owner','manager'));

-- Any active member of the tenant may report (cashiers run the tills). Writes only its own tenant's row.
create or replace function public.ht_sync_beacon(p_device text, p_pending int, p_dead int, p_oldest_at timestamptz default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_tenant uuid := private.core_require_tenant();
begin
  if p_device is null or p_device !~ '^[A-Za-z0-9_-]{8,64}$' then raise exception 'bad_device' using errcode = '22023'; end if;
  if p_pending is null or p_dead is null or p_pending not between 0 and 100000 or p_dead not between 0 and 100000 then
    raise exception 'bad_count' using errcode = '22023';
  end if;
  insert into public.ht_sync_beacons as b (tenant_id, device_id, pending, dead, oldest_pending_at, reported_by, last_seen_at)
  values (v_tenant, p_device, p_pending, p_dead,
          case when p_pending > 0 then least(p_oldest_at, now()) end, auth.uid(), now())
  on conflict (tenant_id, device_id) do update
    set pending = excluded.pending, dead = excluded.dead, oldest_pending_at = excluded.oldest_pending_at,
        reported_by = excluded.reported_by, last_seen_at = excluded.last_seen_at;
end $$;
revoke all on function public.ht_sync_beacon(text, int, int, timestamptz) from public, anon;
grant execute on function public.ht_sync_beacon(text, int, int, timestamptz) to authenticated;

-- The owner-summary contract. security_invoker: clients see their own tenant through the table's policy (owner/manager);
-- the bot reads it with the service role, keyed by the binding's tenant.
create or replace view public.ht_pending_sync with (security_invoker = true) as
  select tenant_id,
         sum(pending)::int as pending_sync,
         sum(dead)::int as dead_sync,
         count(*) filter (where pending + dead > 0)::int as devices,
         min(oldest_pending_at) as oldest_pending_at,
         max(last_seen_at) as last_seen_at
  from public.ht_sync_beacons
  where last_seen_at > now() - interval '14 days'
  group by tenant_id
  having sum(pending) + sum(dead) > 0;
revoke all on public.ht_pending_sync from anon;
grant select on public.ht_pending_sync to authenticated;
