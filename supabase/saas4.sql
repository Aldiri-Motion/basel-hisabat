-- كل مشترك على جهاز واحد بس
-- تفعيل جهاز جديد بيوقّف الجهاز القديم لحاله (بعد ما حكاية يأكّد من لوحة الشركة)

alter table tenants alter column max_devices set default 1;
update tenants set max_devices = 1 where max_devices <> 1;

-- اللي إله أكثر من جهاز مفعّل: بنخلّي آخر جهاز اشتغل عليه، والباقي بيوقف
update devices set approved = false
where id in (
  select id from (
    select d.id, row_number() over (partition by m.tenant_id order by d.last_seen desc nulls last) rn
    from devices d join members m on m.user_id = d.user_id
    where d.approved and not exists (select 1 from vendors v where v.user_id = d.user_id)
  ) x where rn > (select max_devices from tenants t join members m2 on m2.tenant_id = t.id join devices d2 on d2.user_id = m2.user_id where d2.id = x.id)
);

-- التفعيل: إذا الحد مليان، بنوقّف الأقدم ونفعّل الجديد بداله
create or replace function v_device_set(did uuid, ok boolean) returns void language plpgsql security definer set search_path = public as $$
declare t uuid; mx int;
begin
  if not is_vendor() then raise exception 'مش مسموح'; end if;
  if ok is null then delete from devices where id = did; return; end if;
  if ok then
    select m.tenant_id into t from devices d join members m on m.user_id = d.user_id where d.id = did;
    select coalesce(max_devices, 1) into mx from tenants where id = t;
    update devices set approved = false where id in (
      select d.id from devices d join members m on m.user_id = d.user_id
      where m.tenant_id = t and d.approved and d.id <> did
      order by d.last_seen desc nulls last offset greatest(mx - 1, 0)
    );
  end if;
  update devices set approved = ok where id = did;
end $$;

-- الطريقة القديمة كمان بتمشي على نفس القاعدة
drop function if exists device_set(uuid, boolean);
create function device_set(did uuid, ok boolean) returns void language plpgsql security definer set search_path = public as $$
begin perform v_device_set(did, ok); end $$;
revoke all on function device_set(uuid, boolean) from public, anon;
grant execute on function device_set(uuid, boolean) to authenticated;

-- مشترك جديد: جهاز واحد إلا إذا حكاية حدد غير هيك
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
            coalesce(nullif(p->>'max_devices', '')::int, 1), coalesce(p->>'notes', ''))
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
  update tenants set ends_at = date '2099-12-31' where id = tid and plan = 'شراء كامل';
  return tid;
end $$;

select t.name, t.max_devices, d.label, d.approved, d.last_seen
from tenants t join members m on m.tenant_id = t.id join devices d on d.user_id = m.user_id order by t.name, d.last_seen desc;
