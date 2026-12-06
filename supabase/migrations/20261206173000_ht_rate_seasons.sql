-- Season dates on a rate (Galmee Hotel). A rate with dates (for example Holiday season, Meskel to Timket)
-- is used by itself for stays arriving between those dates; the usual rate covers the rest of the year.
-- Only ht_rate_plans gains two columns; ht_create_stay changes in its "no rate chosen" branch only.
alter table public.ht_rate_plans
  add column if not exists season_from date,
  add column if not exists season_to date;
alter table public.ht_rate_plans drop constraint if exists ht_rate_plans_season_check;
alter table public.ht_rate_plans add constraint ht_rate_plans_season_check check (
  (season_from is null) = (season_to is null)
  and (season_to is null or (season_to >= season_from and season_to - season_from <= 366))
  and (season_from is null or not is_default)
);
create index if not exists ht_rate_plans_season_idx on public.ht_rate_plans (tenant_id, room_type_id, season_from)
  where season_from is not null;

create or replace function private.ht_create_stay(
  p_room uuid, p_customer uuid, p_guest_name text, p_guest_phone text, p_check_in date, p_check_out date,
  p_rate_plan uuid, p_nightly_rate numeric, p_adults int, p_children int, p_id_type text, p_id_number text,
  p_nationality text, p_source text, p_notes text, p_check_in_now boolean, p_client_ref uuid, p_request uuid
) returns uuid language plpgsql security definer set search_path = public, private as $$
declare
  v_tenant uuid := private.ht_require_tenant();
  v_role user_role := private.current_app_role();
  v_room ht_rooms%rowtype;
  v_rate numeric(12,2);
  v_plan uuid := p_rate_plan;
  v_customer uuid := p_customer;
  v_booking uuid;
  v_stay uuid;
  v_status text := case when p_check_in_now then 'in_house' else 'reserved' end;
begin
  if p_check_out <= p_check_in then raise exception 'bad_dates'; end if;
  if p_check_out > p_check_in + 366 then raise exception 'bad_dates'; end if;
  if p_check_in_now and p_check_in <> private.ht_today() then raise exception 'check_in_today_only'; end if;
  if p_client_ref is not null then
    select id into v_stay from ht_stays where tenant_id = v_tenant and client_ref = p_client_ref;
    if found then return v_stay; end if;
  end if;

  select * into v_room from ht_rooms where id = p_room and tenant_id = v_tenant for share;
  if not found then raise exception 'room_not_found'; end if;
  if not v_room.in_service then raise exception 'room_out_of_service'; end if;

  if v_plan is not null then
    select nightly_rate into v_rate from ht_rate_plans
     where id = v_plan and tenant_id = v_tenant and room_type_id = v_room.room_type_id and active;
    if not found then raise exception 'rate_not_found'; end if;
  else
    -- A rate with season dates covering the arrival night wins over the usual rate (narrowest season first).
    select id, nightly_rate into v_plan, v_rate from ht_rate_plans
     where tenant_id = v_tenant and room_type_id = v_room.room_type_id and active and not is_default
       and season_from is not null and p_check_in between season_from and season_to
     order by season_to - season_from, created_at desc limit 1;
    if not found then
      select id, nightly_rate into v_plan, v_rate from ht_rate_plans
       where tenant_id = v_tenant and room_type_id = v_room.room_type_id and is_default and active limit 1;
    end if;
  end if;
  if p_nightly_rate is not null and p_nightly_rate is distinct from v_rate then
    if v_role not in ('owner','manager') then raise exception 'rate_override_not_allowed'; end if;
    if p_nightly_rate < 0 then raise exception 'bad_rate'; end if;
    v_rate := p_nightly_rate;
  end if;
  if v_rate is null then raise exception 'rate_not_found'; end if;

  if v_customer is null then
    if coalesce(btrim(p_guest_name), '') = '' then raise exception 'guest_required'; end if;
    if p_guest_phone is not null then
      select id into v_customer from customers where tenant_id = v_tenant and phone = p_guest_phone order by created_at limit 1;
    end if;
    if v_customer is null then
      insert into customers(tenant_id, name, phone) values (v_tenant, btrim(p_guest_name), p_guest_phone) returning id into v_customer;
    end if;
  elsif not exists (select 1 from customers where id = v_customer and tenant_id = v_tenant) then
    raise exception 'guest_not_found';
  end if;

  begin
    insert into bookings(tenant_id, resource_type, resource_id, customer_id, starts_at, ends_at, status)
    values (v_tenant, 'room', p_room, v_customer, private.ht_noon(p_check_in), private.ht_noon(p_check_out),
            case when p_check_in_now then 'checked_in' else 'booked' end)
    returning id into v_booking;
  exception when exclusion_violation then
    raise exception 'room_taken';
  end;

  insert into ht_stays(tenant_id, booking_id, room_id, customer_id, rate_plan_id, nightly_rate, check_in, check_out, status,
                       adults, children, id_type, id_number, nationality, source, notes, checked_in_at, client_ref, created_by)
  values (v_tenant, v_booking, p_room, v_customer, v_plan, v_rate, p_check_in, p_check_out, v_status,
          coalesce(p_adults,1), coalesce(p_children,0), p_id_type, p_id_number, p_nationality, coalesce(p_source,'walk_in'), p_notes,
          case when p_check_in_now then now() end, p_client_ref, auth.uid())
  returning id into v_stay;

  if p_request is not null then
    update ht_booking_requests set status = 'confirmed', stay_id = v_stay, handled_by = auth.uid()
     where id = p_request and tenant_id = v_tenant and status = 'new';
    if not found then raise exception 'request_not_found'; end if;
  end if;
  return v_stay;
end $$;
