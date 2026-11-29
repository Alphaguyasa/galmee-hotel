-- Run after 20261129193000_ht_id_photo_retention.sql. Uses the demo hotel; everything is
-- rolled back by the final raise.
do $t$
declare
  v_t uuid; v_a uuid; v_b uuid; v_due text[]; v_n int; v_b_path text; v_a_path text;
begin
  select id into v_t from public.tenants where name = 'Galmee Hotel Demo';
  select id into v_a from public.ht_stays where tenant_id = v_t and status = 'checked_out' order by check_out limit 1;
  select id into v_b from public.ht_stays where tenant_id = v_t and status = 'checked_out' and id <> v_a order by check_out desc limit 1;
  -- A ended 13 months ago, B ended recently; both have photos.
  update public.ht_stays set check_in = current_date - 400, check_out = current_date - 398, id_photo_path = v_t || '/' || v_a || '-oldoldoldold.jpg' where id = v_a;
  update public.ht_stays set id_photo_path = v_t || '/' || v_b || '-newnewnewnew.jpg' where id = v_b;
  insert into storage.objects (bucket_id, name, created_at) values
    ('ht-guest-ids', v_t || '/' || v_a || '-oldoldoldold.jpg', now() - interval '400 days'),
    ('ht-guest-ids', v_t || '/' || v_b || '-newnewnewnew.jpg', now() - interval '5 days'),
    ('ht-guest-ids', v_t || '/' || v_b || '-orphanoldold.jpg', now() - interval '3 days'),
    ('ht-guest-ids', v_t || '/' || v_b || '-orphannewnew.jpg', now() - interval '1 hour');

  -- Called the way the Edge Function calls them: as service_role.
  set local role service_role;
  select array_agg(name order by name) into v_due from public.ht_id_photo_due(500) where name like v_t || '/%';
  v_n := public.ht_id_photo_purged(array[v_t || '/' || v_a || '-oldoldoldold.jpg', v_t || '/' || v_b || '-newnewnewnew.jpg']);
  reset role;
  select id_photo_path into v_a_path from public.ht_stays where id = v_a;
  select id_photo_path into v_b_path from public.ht_stays where id = v_b;

  raise exception 'RESULTS: due=% purged=% a_path=% b_kept=% auth_due=% anon_due=% auth_purge=% svc_due=% svc_purge=% cron=%',
    (select string_agg(regexp_replace(x, '^.*-(\w+)\.jpg$', '\1'), ',') from unnest(v_due) x),
    v_n, coalesce(v_a_path, 'null'), (v_b_path is not null),
    has_function_privilege('authenticated', 'public.ht_id_photo_due(int)', 'execute'),
    has_function_privilege('anon', 'public.ht_id_photo_due(int)', 'execute'),
    has_function_privilege('authenticated', 'public.ht_id_photo_purged(text[])', 'execute'),
    has_function_privilege('service_role', 'public.ht_id_photo_due(int)', 'execute'),
    has_function_privilege('service_role', 'public.ht_id_photo_purged(text[])', 'execute'),
    (select schedule from cron.job where jobname = 'ht-id-photo-retention');
end $t$;
