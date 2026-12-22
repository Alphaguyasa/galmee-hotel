-- Kitchen breakfast list at 6:00: each morning, a hotel that set a kitchen Telegram
-- chat gets the list of who slept there last night (room, guest, adults+children,
-- who leaves today). Nothing is sent when nobody stayed, before 06:00 or after
-- 10:00 Addis time, or twice for the same morning. Delivery is the notifications
-- sender's job; this only queues rows. Same rule as breakfastList in
-- src/lib/breakfast.ts: arrived before the morning, and still in the house or
-- checked out that morning or later.

alter table public.ht_sites
  add column kitchen_telegram text check (char_length(kitchen_telegram) <= 40);
-- anon reads ht_sites through column grants only, so the new column stays private.

create table public.ht_kitchen_sends (
  tenant_id uuid not null default private.current_tenant() references public.tenants(id) on delete cascade,
  morning date not null,
  guests int not null check (guests > 0),
  sent_at timestamptz not null default now(),
  primary key (tenant_id, morning)
);
alter table public.ht_kitchen_sends enable row level security;
revoke all on public.ht_kitchen_sends from anon;
revoke insert, update, delete, truncate on public.ht_kitchen_sends from authenticated;
create policy ht_kitchen_sends_sel on public.ht_kitchen_sends for select to authenticated
  using (tenant_id = (select private.current_tenant()));

-- Who eats breakfast at one hotel on one morning, in room-number order.
create function private.ht_breakfast_rows(p_tenant uuid, p_morning date)
returns table (room text, guest text, adults int, children int, leaves boolean)
language sql stable set search_path = public, private as $$
  select r.number, c.name, st.adults, st.children,
         st.check_out <= p_morning
           or (st.status = 'checked_out' and (st.checked_out_at at time zone 'Africa/Addis_Ababa')::date = p_morning)
    from ht_stays st
    join ht_rooms r on r.tenant_id = st.tenant_id and r.id = st.room_id
    join customers c on c.id = st.customer_id
   where st.tenant_id = p_tenant
     and st.check_in < p_morning
     and (st.status = 'in_house'
          or (st.status = 'checked_out' and (st.checked_out_at at time zone 'Africa/Addis_Ababa')::date >= p_morning))
   order by nullif(substring(r.number from '^[0-9]+'), '')::int nulls last, r.number, c.name
$$;
revoke all on function private.ht_breakfast_rows(uuid, date) from public, anon, authenticated;

-- Queues today's list for every hotel with a kitchen chat. Returns how many were queued.
create function private.ht_queue_breakfast_lists(p_now timestamptz default now()) returns int
language plpgsql security definer set search_path = public, private as $$
declare
  v_local timestamp := p_now at time zone 'Africa/Addis_Ababa';
  v_morning date := v_local::date;
  v_site record;
  v_lang text;
  v_rooms int; v_adults int; v_children int;
  v_lines text;
  v_more int;
  v_body text;
  v_new int;
  v_sent int := 0;
begin
  if v_local::time < time '06:00' or v_local::time >= time '10:00' then
    return 0;
  end if;

  for v_site in
    select s.tenant_id, btrim(s.kitchen_telegram) as chat
      from ht_sites s
     where nullif(btrim(s.kitchen_telegram), '') is not null
  loop
    select count(distinct b.room), coalesce(sum(b.adults), 0), coalesce(sum(b.children), 0)
      into v_rooms, v_adults, v_children
      from private.ht_breakfast_rows(v_site.tenant_id, v_morning) b;
    continue when v_rooms = 0;

    insert into ht_kitchen_sends(tenant_id, morning, guests)
      values (v_site.tenant_id, v_morning, v_adults + v_children)
      on conflict do nothing;
    get diagnostics v_new = row_count;
    continue when v_new = 0;

    select coalesce(default_lang, 'am') into v_lang from tenants where id = v_site.tenant_id;

    select string_agg(
             l.room || ' ' || l.guest || ' ' || l.adults || case when l.children > 0 then '+' || l.children else '' end
             || case when l.leaves then case v_lang when 'om' then ' (har''a ba''a)' when 'en' then ' (leaves today)' else ' (ዛሬ ይወጣል)' end else '' end,
             E'\n' order by l.n)
      into v_lines
      from private.ht_breakfast_rows(v_site.tenant_id, v_morning)
             with ordinality as l(room, guest, adults, children, leaves, n)
     where l.n <= 60;
    select greatest(count(*) - 60, 0) into v_more from private.ht_breakfast_rows(v_site.tenant_id, v_morning);

    v_body := case v_lang
      when 'om' then 'Ciree ' || private.ht_eth_date(v_morning, v_lang) || ': kutaalee ' || v_rooms
                     || ', ga''eessota ' || v_adults || ', daa''imman ' || v_children
      when 'en' then 'Breakfast ' || private.ht_eth_date(v_morning, v_lang) || ': ' || v_rooms || ' rooms, '
                     || v_adults || ' adults, ' || v_children || ' children'
      else 'ቁርስ ' || private.ht_eth_date(v_morning, v_lang) || '፡ ' || v_rooms || ' ክፍሎች፣ '
           || v_adults || ' አዋቂዎች፣ ' || v_children || ' ልጆች'
    end || E'\n' || v_lines
      || case when v_more > 0 then E'\n+' || v_more else '' end;

    insert into notifications(tenant_id, channel, to_addr, body)
      values (v_site.tenant_id, 'telegram', v_site.chat, v_body);
    v_sent := v_sent + 1;
  end loop;
  return v_sent;
end $$;
revoke all on function private.ht_queue_breakfast_lists(timestamptz) from public, anon, authenticated;

-- 06:05 Addis time (03:05 UTC) every day.
select cron.schedule('ht-breakfast-lists', '5 3 * * *', 'select private.ht_queue_breakfast_lists()');
