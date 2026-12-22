-- Kitchen breakfast list (pending/20261209140000_ht_kitchen_breakfast.sql).
-- Run inside the same block as the migration; always rolls back.
-- Expect: early=0 first=1 again=0 late=0 empty=0 others=0 body starts with "Breakfast",
--         left_that_morning=t leaves=t left_evening_before=f,
--         anon_col=f anon_exec=f auth_exec=f auth_insert=f cron=1
--   (tenant t = 'Galmee Hotel Demo', which must have someone in the house).
do $$
declare
  t uuid; s record; m date := (now() at time zone 'Africa/Addis_Ababa')::date;
  n_early int; n_first int; n_again int; n_late int; n_empty int; n_others int; b text;
  left_m boolean; left_leaves boolean; left_eve boolean;
begin
  select id into t from tenants where name = 'Galmee Hotel Demo';
  update tenants set default_lang = 'en' where id = t;
  insert into ht_sites(tenant_id, slug, display_name, kitchen_telegram)
    values (t, 'zz-test-' || substr(md5(random()::text), 1, 6), 'Test Lodge', ' 777 ')
    on conflict (tenant_id) do update set kitchen_telegram = ' 777 ';

  -- One in-house guest who left this morning at 05:00 Addis, and one who left last night 23:30.
  select st.id, r.number into s from ht_stays st join ht_rooms r on r.id = st.room_id
   where st.tenant_id = t and st.status = 'in_house' and st.check_in < m order by r.number limit 1;
  update ht_stays set status = 'checked_out', checked_out_at = (m::timestamp + time '05:00') at time zone 'Africa/Addis_Ababa' where id = s.id;
  select bool_or(true), bool_or(leaves) into left_m, left_leaves from private.ht_breakfast_rows(t, m) where room = s.number;
  update ht_stays set checked_out_at = ((m - 1)::timestamp + time '23:30') at time zone 'Africa/Addis_Ababa' where id = s.id;
  select coalesce(bool_or(true), false) into left_eve from private.ht_breakfast_rows(t, m) where room = s.number;

  n_early := private.ht_queue_breakfast_lists((m::timestamp + time '05:59') at time zone 'Africa/Addis_Ababa');
  n_first := private.ht_queue_breakfast_lists((m::timestamp + time '06:05') at time zone 'Africa/Addis_Ababa');
  n_again := private.ht_queue_breakfast_lists((m::timestamp + time '07:00') at time zone 'Africa/Addis_Ababa');
  n_late := private.ht_queue_breakfast_lists(((m + 1)::timestamp + time '10:30') at time zone 'Africa/Addis_Ababa');
  n_empty := private.ht_queue_breakfast_lists(timestamptz '2020-01-01 04:00:00Z');
  select max(body) into b from notifications where tenant_id = t and channel = 'telegram' and to_addr = '777';
  select count(*) into n_others from ht_kitchen_sends where tenant_id <> t;

  raise exception 'RESULTS early=% first=% again=% late=% empty=% others=% left_that_morning=% leaves=% left_evening_before=% anon_col=% anon_exec=% auth_exec=% auth_insert=% cron=% body=[%]',
    n_early, n_first, n_again, n_late, n_empty, n_others, left_m, left_leaves, left_eve,
    has_column_privilege('anon', 'public.ht_sites', 'kitchen_telegram', 'select'),
    has_function_privilege('anon', 'private.ht_queue_breakfast_lists(timestamptz)', 'execute'),
    has_function_privilege('authenticated', 'private.ht_queue_breakfast_lists(timestamptz)', 'execute'),
    has_table_privilege('authenticated', 'public.ht_kitchen_sends', 'insert'),
    (select count(*) from cron.job where jobname = 'ht-breakfast-lists'),
    left(b, 300);
end $$;
