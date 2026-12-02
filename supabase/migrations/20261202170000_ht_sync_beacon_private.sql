-- Hardening pattern: the security definer body lives in private; public keeps a thin security invoker wrapper.
alter function public.ht_sync_beacon(text, int, int, timestamptz) set schema private;
create function public.ht_sync_beacon(p_device text, p_pending int, p_dead int, p_oldest_at timestamptz default null)
returns void language sql security invoker set search_path = '' as $$ select private.ht_sync_beacon(p_device, p_pending, p_dead, p_oldest_at) $$;
revoke all on function private.ht_sync_beacon(text, int, int, timestamptz) from public, anon;
grant execute on function private.ht_sync_beacon(text, int, int, timestamptz) to authenticated;
revoke all on function public.ht_sync_beacon(text, int, int, timestamptz) from public, anon;
grant execute on function public.ht_sync_beacon(text, int, int, timestamptz) to authenticated;
