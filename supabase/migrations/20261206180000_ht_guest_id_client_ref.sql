-- Offline check-in (Galmee Hotel). The reception phone's offline queue sends every call with p_client_ref,
-- so ht_set_guest_id gets that argument. It is accepted and not stored: the call is already safe to repeat
-- (the same register details are written again, and checking in a stay that is already in the house does nothing).
drop function if exists public.ht_set_guest_id(uuid, text, text, text, text, text, text, text, boolean);
create function public.ht_set_guest_id(
  p_stay uuid, p_id_type text default null, p_id_number text default null, p_nationality text default null,
  p_coming_from text default null, p_going_to text default null, p_purpose text default null,
  p_photo_path text default null, p_check_in boolean default false, p_client_ref uuid default null
) returns void language sql set search_path = public, private as $$
  select private.ht_set_guest_id(p_stay, p_id_type, p_id_number, p_nationality, p_coming_from, p_going_to, p_purpose, p_photo_path, p_check_in)
$$;
revoke all on function public.ht_set_guest_id(uuid, text, text, text, text, text, text, text, boolean, uuid) from public, anon;
grant execute on function public.ht_set_guest_id(uuid, text, text, text, text, text, text, text, boolean, uuid) to authenticated, service_role;
