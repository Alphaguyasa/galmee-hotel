-- ID photo retention. Guest ID photos are deleted one year after the stay ended, and photos
-- that never got linked to a stay (retakes, "Remove", abandoned check-ins) after two days.
-- Storage refuses direct SQL deletes, so the database only lists what is due; the
-- ht-id-photo-retention Edge Function removes the files through the Storage API and then
-- clears the stays' paths. Nothing here is callable by hotel users or anonymous visitors.

create function private.ht_id_photo_due(p_limit int default 500)
returns table (name text) language sql stable security definer set search_path = '' as $$
  select o.name
  from storage.objects o
  left join public.ht_stays s on s.id_photo_path = o.name
  where o.bucket_id = 'ht-guest-ids'
    and (
      (s.id is null and o.created_at < now() - interval '2 days')
      or (s.status in ('checked_out', 'cancelled', 'no_show')
          and s.check_out < (now() at time zone 'Africa/Addis_Ababa')::date - interval '1 year')
    )
  order by o.created_at
  limit greatest(1, least(coalesce(p_limit, 500), 1000))
$$;

-- Clears the path on stays whose photo file was removed. Only stays that are past retention
-- are touched, so a wrong name list can never unlink a current guest's photo.
create function private.ht_id_photo_purged(p_names text[])
returns int language plpgsql security definer set search_path = '' as $$
declare v_count int;
begin
  update public.ht_stays s set id_photo_path = null
  where s.id_photo_path = any (coalesce(p_names, '{}'))
    and s.status in ('checked_out', 'cancelled', 'no_show')
    and s.check_out < (now() at time zone 'Africa/Addis_Ababa')::date - interval '1 year';
  get diagnostics v_count = row_count;
  return v_count;
end $$;

-- The public wrappers are definers because service_role has no usage on schema private;
-- execute on them is granted to service_role only.
create function public.ht_id_photo_due(p_limit int default 500)
returns table (name text) language sql stable security definer set search_path = '' as $$
  select * from private.ht_id_photo_due(p_limit)
$$;

create function public.ht_id_photo_purged(p_names text[])
returns int language sql security definer set search_path = '' as $$
  select private.ht_id_photo_purged(p_names)
$$;

revoke all on function private.ht_id_photo_due(int) from public, anon, authenticated;
revoke all on function private.ht_id_photo_purged(text[]) from public, anon, authenticated;
revoke all on function public.ht_id_photo_due(int) from public, anon, authenticated;
revoke all on function public.ht_id_photo_purged(text[]) from public, anon, authenticated;
grant execute on function private.ht_id_photo_due(int) to service_role;
grant execute on function private.ht_id_photo_purged(text[]) to service_role;
grant execute on function public.ht_id_photo_due(int) to service_role;
grant execute on function public.ht_id_photo_purged(text[]) to service_role;

-- Daily at 03:17 Addis time (00:17 UTC): wake the Edge Function with the shared cron secret,
-- only when something is due. The function URL sits next to galmee-notify's.
create function private.ht_id_photo_retention_tick()
returns bigint language plpgsql security definer set search_path = '' as $$
declare v_url text; v_secret text;
begin
  if not exists (select 1 from private.ht_id_photo_due(1)) then return 0; end if;
  select regexp_replace(notify_url, '/functions/v1/.*$', '/functions/v1/ht-id-photo-retention')
    into v_url from public.bot_settings where id;
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'galmee_cron_secret';
  if v_url is null or v_secret is null then return null; end if;
  return net.http_post(url := v_url, body := '{}'::jsonb,
    headers := jsonb_build_object('content-type', 'application/json', 'x-galmee-cron-secret', v_secret),
    timeout_milliseconds := 60000);
end $$;

revoke all on function private.ht_id_photo_retention_tick() from public, anon, authenticated;

select cron.schedule('ht-id-photo-retention', '17 0 * * *', 'select private.ht_id_photo_retention_tick()');
