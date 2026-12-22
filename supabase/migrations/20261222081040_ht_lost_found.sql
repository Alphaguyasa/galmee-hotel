-- ht_lost_found: things guests leave behind. Housekeeping or reception logs the item (what, where, which
-- stay if known); reception can send the guest one "we found your ..." message; the item is closed as
-- returned (any member) or given away / thrown out (owner or manager, after 30 days held).
--
-- Table read by the business (RLS by tenant), written only through the three functions below.
-- The message goes to the stay's guest: Telegram if they are linked, else SMS (SMS rows wait in the queue
-- until SMS is switched on, as all SMS do). Once per item; persona 'customer', class 'transactional'.

create table public.ht_lost_found (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null default private.current_tenant() references public.tenants(id) on delete cascade,
  found_on date not null default ((now() at time zone 'Africa/Addis_Ababa')::date),
  stay_id uuid references public.ht_stays(id) on delete set null,
  place text check (char_length(place) <= 60),
  description text not null check (char_length(btrim(description)) between 2 and 200),
  found_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  status text not null default 'held' check (status in ('held','returned','disposed')),
  closed_at timestamptz,
  closed_by uuid,
  close_note text check (char_length(close_note) <= 200),
  notified_at timestamptz,
  notification_id uuid references public.notifications(id) on delete set null
);
create index ht_lost_found_list_idx on public.ht_lost_found (tenant_id, status, found_on desc);
create index ht_lost_found_stay_idx on public.ht_lost_found (stay_id);
create index ht_lost_found_notification_idx on public.ht_lost_found (notification_id);
alter table public.ht_lost_found enable row level security;
create policy ht_lost_found_read on public.ht_lost_found for select to authenticated
  using (tenant_id = (select private.current_tenant()));
revoke all on public.ht_lost_found from anon;
revoke insert, update, delete, truncate, references, trigger on public.ht_lost_found from authenticated;
grant select on public.ht_lost_found to authenticated;

create or replace function private.ht_lost_found_add_impl(p_stay uuid, p_place text, p_description text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := private.core_require_tenant();
  v_id uuid;
begin
  if p_stay is not null and not exists (select 1 from public.ht_stays s where s.id = p_stay and s.tenant_id = v_tenant) then
    raise exception 'stay_not_found' using errcode = 'P0002';
  end if;
  if p_description is null or char_length(btrim(p_description)) not between 2 and 200
     or char_length(coalesce(p_place, '')) > 60 then
    raise exception 'bad_input' using errcode = '22023';
  end if;
  insert into public.ht_lost_found (tenant_id, stay_id, place, description, found_by)
    values (v_tenant, p_stay, nullif(btrim(p_place), ''), btrim(p_description), auth.uid())
    returning id into v_id;
  return v_id;
end $$;
revoke all on function private.ht_lost_found_add_impl(uuid, text, text) from public, anon, authenticated;
grant execute on function private.ht_lost_found_add_impl(uuid, text, text) to authenticated;

create or replace function public.ht_lost_found_add(p_stay uuid, p_place text, p_description text)
returns uuid language sql security invoker set search_path = public, private
as $$ select private.ht_lost_found_add_impl(p_stay, p_place, p_description) $$;
revoke all on function public.ht_lost_found_add(uuid, text, text) from public, anon;
grant execute on function public.ht_lost_found_add(uuid, text, text) to authenticated;

create or replace function private.ht_lost_found_notify_impl(p_id uuid, p_body text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := private.core_require_tenant();
  f public.ht_lost_found;
  v_chat text;
  v_phone text;
  v_channel text;
  v_to text;
begin
  select * into f from public.ht_lost_found x where x.id = p_id and x.tenant_id = v_tenant for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if f.status <> 'held' then raise exception 'closed' using errcode = '22023'; end if;
  if f.notified_at is not null then raise exception 'already_sent' using errcode = '22023'; end if;
  if f.stay_id is null then raise exception 'no_guest' using errcode = '22023'; end if;
  if p_body is null or char_length(btrim(p_body)) = 0 or char_length(p_body) > 400 then
    raise exception 'bad_body' using errcode = '22023';
  end if;
  select c.telegram_chat_id, regexp_replace(coalesce(c.phone, ''), '[\s-]', '', 'g') into v_chat, v_phone
    from public.ht_stays s join public.customers c on c.id = s.customer_id and c.tenant_id = s.tenant_id
   where s.id = f.stay_id and s.tenant_id = v_tenant;
  if v_chat is not null and v_chat ~ '^-?[0-9]{1,20}$' then
    v_channel := 'telegram'; v_to := v_chat;
  elsif v_phone ~ '^\+?[0-9]{9,15}$' then
    v_channel := 'sms'; v_to := v_phone;
  else
    raise exception 'no_contact' using errcode = '22023';
  end if;
  update public.ht_lost_found
     set notified_at = now(),
         notification_id = private.bot_queue_notification(v_tenant, v_channel, v_to, p_body, 'transactional', 'customer')
   where id = p_id;
  return v_channel;
end $$;
revoke all on function private.ht_lost_found_notify_impl(uuid, text) from public, anon, authenticated;
grant execute on function private.ht_lost_found_notify_impl(uuid, text) to authenticated;

create or replace function public.ht_lost_found_notify(p_id uuid, p_body text)
returns text language sql security invoker set search_path = public, private
as $$ select private.ht_lost_found_notify_impl(p_id, p_body) $$;
revoke all on function public.ht_lost_found_notify(uuid, text) from public, anon;
grant execute on function public.ht_lost_found_notify(uuid, text) to authenticated;

create or replace function private.ht_lost_found_close_impl(p_id uuid, p_outcome text, p_note text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := private.core_require_tenant();
  f public.ht_lost_found;
begin
  if p_outcome not in ('returned', 'disposed') or char_length(coalesce(p_note, '')) > 200 then
    raise exception 'bad_input' using errcode = '22023';
  end if;
  select * into f from public.ht_lost_found x where x.id = p_id and x.tenant_id = v_tenant for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if f.status <> 'held' then raise exception 'closed' using errcode = '22023'; end if;
  if p_outcome = 'disposed' then
    if private.current_app_role() not in ('owner', 'manager') then
      raise exception 'not_permitted' using errcode = '42501';
    end if;
    if f.found_on > ((now() at time zone 'Africa/Addis_Ababa')::date - 30) then
      raise exception 'too_soon' using errcode = '22023';
    end if;
  end if;
  update public.ht_lost_found
     set status = p_outcome, closed_at = now(), closed_by = auth.uid(), close_note = nullif(btrim(p_note), '')
   where id = p_id;
  return true;
end $$;
revoke all on function private.ht_lost_found_close_impl(uuid, text, text) from public, anon, authenticated;
grant execute on function private.ht_lost_found_close_impl(uuid, text, text) to authenticated;

create or replace function public.ht_lost_found_close(p_id uuid, p_outcome text, p_note text)
returns boolean language sql security invoker set search_path = public, private
as $$ select private.ht_lost_found_close_impl(p_id, p_outcome, p_note) $$;
revoke all on function public.ht_lost_found_close(uuid, text, text) from public, anon;
grant execute on function public.ht_lost_found_close(uuid, text, text) to authenticated;
