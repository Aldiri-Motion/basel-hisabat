-- نوع المصلحة + قفل جلسات صاحب بيّاع
alter table tenants add column if not exists business_type text not null default '';
alter table vendors add column if not exists min_iat timestamptz;
create or replace function is_vendor() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from vendors v where v.user_id = auth.uid()
    and (v.min_iat is null or coalesce((auth.jwt()->>'iat')::bigint, 0) >= extract(epoch from v.min_iat)::bigint))
$$;
create or replace function v_tenant_save(p jsonb) returns uuid language plpgsql security definer set search_path = public as $$
declare tid uuid := nullif(p->>'id', '')::uuid;
begin
  if not is_vendor() then raise exception 'مش مسموح'; end if;
  if coalesce(trim(p->>'name'), '') = '' then raise exception 'اكتب اسم المصلحة'; end if;
  if tid is null then
    if coalesce(trim(p->>'owner_name'), '') = '' then raise exception 'اكتب الاسم الرباعي لصاحب المصلحة'; end if;
    if coalesce(trim(p->>'phone'), '') = '' then raise exception 'اكتب رقم الجوال'; end if;
    insert into tenants (name, business_type, owner_name, owner_email, phone, plan, price, status, starts_at, ends_at, max_devices, notes)
    values (trim(p->>'name'), coalesce(trim(p->>'business_type'), ''), trim(p->>'owner_name'), lower(trim(coalesce(p->>'owner_email', ''))), trim(p->>'phone'),
            coalesce(nullif(p->>'plan', ''), 'شهري'), coalesce(nullif(p->>'price', '')::numeric, 0), 'active',
            coalesce(nullif(p->>'starts_at', '')::date, current_date), coalesce(nullif(p->>'ends_at', '')::date, current_date + 30),
            coalesce(nullif(p->>'max_devices', '')::int, 2), coalesce(p->>'notes', ''))
    returning id into tid;
    insert into shops (name, sort, tenant_id) values (trim(p->>'name'), 1, tid);
    insert into settings (business_name, tenant_id) values (trim(p->>'name'), tid);
  else
    update tenants set name = trim(p->>'name'), business_type = coalesce(trim(p->>'business_type'), business_type),
      owner_name = coalesce(trim(p->>'owner_name'), owner_name), owner_email = lower(trim(coalesce(p->>'owner_email', owner_email))),
      phone = coalesce(trim(p->>'phone'), phone), plan = coalesce(nullif(p->>'plan', ''), plan), price = coalesce(nullif(p->>'price', '')::numeric, price),
      starts_at = coalesce(nullif(p->>'starts_at', '')::date, starts_at), ends_at = coalesce(nullif(p->>'ends_at', '')::date, ends_at),
      max_devices = coalesce(nullif(p->>'max_devices', '')::int, max_devices), notes = coalesce(p->>'notes', notes)
    where id = tid;
    update settings set business_name = trim(p->>'name') where tenant_id = tid;
  end if;
  return tid;
end $$;
