-- ============================================================
-- بيّاع كشركة: كل محل «مشترك» إله نظامه وبياناته وإشعاراته
-- المشترك بيشوف بياناته هو بس (الحماية بقاعدة البيانات نفسها)
-- ============================================================

-- ١) المشتركين واشتراكاتهم
create table if not exists tenants (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  owner_name text not null default '',
  owner_email text not null default '',
  phone text not null default '',
  plan text not null default 'شهري',
  price numeric not null default 0,
  status text not null default 'active' check (status in ('active', 'paused')),
  starts_at date not null default current_date,
  ends_at date not null default (current_date + 30),
  max_devices int not null default 2,
  notes text not null default '',
  created_at timestamptz not null default now()
);
create table if not exists members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  tenant_id uuid not null references tenants(id) on delete cascade,
  role text not null default 'owner',
  created_at timestamptz not null default now()
);
alter table tenants enable row level security;
alter table members enable row level security;

create or replace function my_tenant() returns uuid language sql stable security definer set search_path = public as $$
  select tenant_id from members where user_id = auth.uid()
$$;
create or replace function tenant_active(t uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from tenants where id = t and status = 'active' and ends_at >= current_date)
$$;
-- مين بيقدر يشتغل: عضو بمشترك اشتراكه شغّال، وعلى جهاز مفعّل (صاحب بيّاع معفي من قفل الجهاز)
create or replace function is_admin() returns boolean language sql stable security definer set search_path = public as $$
  select my_tenant() is not null and tenant_active(my_tenant())
     and (is_vendor() or exists (select 1 from devices d where d.user_id = auth.uid() and d.device_id = req_device() and d.approved))
$$;

-- ٢) باسل أول مشترك، وكل البيانات الموجودة إله
do $$
declare t uuid; bn text;
begin
  if not exists (select 1 from tenants) then
    select coalesce(nullif(business_name, ''), 'محل باسل') into bn from settings limit 1;
    insert into tenants (name, owner_name, plan, ends_at) values (coalesce(bn, 'محل باسل'), 'باسل المشني', 'شهري', current_date + 30) returning id into t;
    insert into members (user_id, tenant_id, role) select user_id, t, 'owner' from admins on conflict do nothing;
  end if;
end $$;

alter table shops add column if not exists tenant_id uuid references tenants(id) on delete cascade;
update shops set tenant_id = (select id from tenants order by created_at limit 1) where tenant_id is null;
alter table shops alter column tenant_id set default my_tenant();
alter table shops alter column tenant_id set not null;

-- الإعدادات صارت لكل مشترك
do $$
declare c text;
begin
  for c in select conname from pg_constraint where conrelid = 'settings'::regclass and contype = 'c' loop
    execute format('alter table settings drop constraint %I', c);
  end loop;
end $$;
create sequence if not exists settings_id_seq start 2;
alter table settings alter column id set default nextval('settings_id_seq');
alter table settings add column if not exists tenant_id uuid references tenants(id) on delete cascade;
update settings set tenant_id = (select id from tenants order by created_at limit 1) where tenant_id is null;
alter table settings alter column tenant_id set default my_tenant();
create unique index if not exists settings_tenant on settings (tenant_id);

-- ٣) الحماية: كل مشترك بيشوف إشياته بس
create or replace function my_shops() returns setof uuid language sql stable security definer set search_path = public as $$
  select id from shops where tenant_id = my_tenant()
$$;
do $$
declare t text;
begin
  foreach t in array array['settings','shops','categories','products','customers','orders','ledger','purchases','entries'] loop
    execute format('drop policy if exists "owner only" on %I', t);
    execute format('drop policy if exists "tenant" on %I', t);
  end loop;
end $$;
create policy "tenant" on settings for all using (is_admin() and tenant_id = my_tenant()) with check (is_admin() and tenant_id = my_tenant());
create policy "tenant" on shops for all using (is_admin() and tenant_id = my_tenant()) with check (is_admin() and tenant_id = my_tenant());
create policy "tenant" on categories for all using (is_admin() and shop_id in (select my_shops())) with check (is_admin() and shop_id in (select my_shops()));
create policy "tenant" on products for all using (is_admin() and shop_id in (select my_shops())) with check (is_admin() and shop_id in (select my_shops()));
create policy "tenant" on customers for all using (is_admin() and shop_id in (select my_shops())) with check (is_admin() and shop_id in (select my_shops()));
create policy "tenant" on orders for all using (is_admin() and shop_id in (select my_shops())) with check (is_admin() and shop_id in (select my_shops()));
create policy "tenant" on purchases for all using (is_admin() and shop_id in (select my_shops())) with check (is_admin() and shop_id in (select my_shops()));
create policy "tenant" on entries for all using (is_admin() and shop_id in (select my_shops())) with check (is_admin() and shop_id in (select my_shops()));
create policy "tenant" on ledger for all
  using (is_admin() and customer_id in (select id from customers where shop_id in (select my_shops())))
  with check (is_admin() and customer_id in (select id from customers where shop_id in (select my_shops())));

-- البيع والإلغاء والمشتريات صاروا يمشوا تحت نفس الحماية (ما بيقدر يلمس محل مش إله)
alter function pos_sale(jsonb) security invoker;
alter function cancel_sale(uuid) security invoker;
alter function add_purchase(jsonb) security invoker;

-- الحسابات الجديدة ما عادت تصير مدير لحالها
drop trigger if exists on_auth_user_created_admin on auth.users;

-- ٤) معلومات حسابي واشتراكي (للتطبيق)
create or replace function my_account() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'vendor', is_vendor(),
    'tenant', t.id, 'name', t.name, 'status', t.status, 'ends_at', t.ends_at,
    'active', t.id is not null and t.status = 'active' and t.ends_at >= current_date,
    'days_left', case when t.id is null then null else t.ends_at - current_date end)
  from (select 1) x left join tenants t on t.id = my_tenant()
$$;
grant execute on function my_account() to authenticated;

-- ٥) لوحة الشركة (لصاحب بيّاع بس)
create or replace function v_tenants() returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not is_vendor() then raise exception 'مش مسموح'; end if;
  return coalesce((select jsonb_agg(x order by x->>'created_at' desc) from (
    select to_jsonb(t) || jsonb_build_object(
      'active', t.status = 'active' and t.ends_at >= current_date,
      'days_left', t.ends_at - current_date,
      'users', (select coalesce(jsonb_agg(jsonb_build_object('user_id', m.user_id, 'email', u.email, 'role', m.role, 'vendor', exists (select 1 from vendors v where v.user_id = m.user_id))), '[]') from members m join auth.users u on u.id = m.user_id where m.tenant_id = t.id),
      'devices', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'label', d.label, 'approved', d.approved, 'last_seen', d.last_seen, 'code', upper(left(replace(d.id::text, '-', ''), 6)), 'email', u.email) order by d.last_seen desc), '[]')
                  from devices d join members m on m.user_id = d.user_id join auth.users u on u.id = d.user_id where m.tenant_id = t.id and not exists (select 1 from vendors v where v.user_id = d.user_id)),
      'products', (select count(*) from products p join shops s on s.id = p.shop_id where s.tenant_id = t.id),
      'sales30', (select coalesce(sum(o.total), 0) from orders o join shops s on s.id = o.shop_id where s.tenant_id = t.id and o.status = 'done' and o.created_at > now() - interval '30 days'),
      'orders30', (select count(*) from orders o join shops s on s.id = o.shop_id where s.tenant_id = t.id and o.status = 'done' and o.created_at > now() - interval '30 days'),
      'last_sale', (select max(o.created_at) from orders o join shops s on s.id = o.shop_id where s.tenant_id = t.id)
    ) x from tenants t) q), '[]');
end $$;

create or replace function v_tenant_save(p jsonb) returns uuid language plpgsql security definer set search_path = public as $$
declare tid uuid := nullif(p->>'id', '')::uuid;
begin
  if not is_vendor() then raise exception 'مش مسموح'; end if;
  if coalesce(trim(p->>'name'), '') = '' then raise exception 'اكتب اسم المحل'; end if;
  if tid is null then
    insert into tenants (name, owner_name, owner_email, phone, plan, price, status, starts_at, ends_at, max_devices, notes)
    values (trim(p->>'name'), coalesce(p->>'owner_name', ''), lower(trim(coalesce(p->>'owner_email', ''))), coalesce(p->>'phone', ''),
            coalesce(nullif(p->>'plan', ''), 'شهري'), coalesce((p->>'price')::numeric, 0), 'active',
            coalesce(nullif(p->>'starts_at', '')::date, current_date), coalesce(nullif(p->>'ends_at', '')::date, current_date + 30),
            coalesce((p->>'max_devices')::int, 2), coalesce(p->>'notes', ''))
    returning id into tid;
    insert into shops (name, sort, tenant_id) values (coalesce(nullif(p->>'shop_name', ''), trim(p->>'name')), 1, tid);
    insert into settings (business_name, tenant_id) values (trim(p->>'name'), tid);
  else
    update tenants set name = trim(p->>'name'), owner_name = coalesce(p->>'owner_name', owner_name),
      owner_email = lower(trim(coalesce(p->>'owner_email', owner_email))), phone = coalesce(p->>'phone', phone),
      plan = coalesce(nullif(p->>'plan', ''), plan), price = coalesce((p->>'price')::numeric, price),
      starts_at = coalesce(nullif(p->>'starts_at', '')::date, starts_at), ends_at = coalesce(nullif(p->>'ends_at', '')::date, ends_at),
      max_devices = coalesce((p->>'max_devices')::int, max_devices), notes = coalesce(p->>'notes', notes)
    where id = tid;
  end if;
  return tid;
end $$;

-- تمديد بالأيام (٣٠ = شهر، ٣٦٥ = سنة) أو تشغيل/إيقاف
create or replace function v_tenant_extend(tid uuid, days int) returns date language plpgsql security definer set search_path = public as $$
declare e date;
begin
  if not is_vendor() then raise exception 'مش مسموح'; end if;
  update tenants set ends_at = greatest(ends_at, current_date) + days, status = 'active' where id = tid returning ends_at into e;
  return e;
end $$;
create or replace function v_tenant_status(tid uuid, st text) returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_vendor() then raise exception 'مش مسموح'; end if;
  update tenants set status = case when st = 'paused' then 'paused' else 'active' end where id = tid;
end $$;
-- تفعيل جهاز مع حد الأجهزة للاشتراك
create or replace function v_device_set(did uuid, ok boolean) returns void language plpgsql security definer set search_path = public as $$
declare t uuid; n int; mx int;
begin
  if not is_vendor() then raise exception 'مش مسموح'; end if;
  if ok is null then delete from devices where id = did; return; end if;
  if ok then
    select m.tenant_id into t from devices d join members m on m.user_id = d.user_id where d.id = did;
    select max_devices into mx from tenants where id = t;
    select count(*) into n from devices d join members m on m.user_id = d.user_id where m.tenant_id = t and d.approved and d.id <> did;
    if n >= coalesce(mx, 2) then raise exception 'وصل الحد: % أجهزة لهاد الاشتراك. زيد الحد أو وقّف جهاز ثاني', mx; end if;
  end if;
  update devices set approved = ok where id = did;
end $$;
revoke all on function v_tenants() from public, anon;
revoke all on function v_tenant_save(jsonb) from public, anon;
revoke all on function v_tenant_extend(uuid, int) from public, anon;
revoke all on function v_tenant_status(uuid, text) from public, anon;
revoke all on function v_device_set(uuid, boolean) from public, anon;
grant execute on function v_tenants(), v_tenant_save(jsonb), v_tenant_extend(uuid, int), v_tenant_status(uuid, text), v_device_set(uuid, boolean) to authenticated;

-- ٦) الإشعارات لكل مشترك
alter table push_subs add column if not exists tenant_id uuid references tenants(id) on delete cascade;
alter table push_log add column if not exists tenant_id uuid references tenants(id) on delete cascade;
alter table push_log add column if not exists for_vendor boolean not null default false;
update push_subs set tenant_id = (select id from tenants order by created_at limit 1) where tenant_id is null;
update push_log set tenant_id = (select id from tenants order by created_at limit 1) where tenant_id is null and not for_vendor;

create or replace function push_save(s jsonb) returns void language plpgsql security definer set search_path = public as $$
begin
  if not (is_admin() or is_vendor()) then raise exception 'غير مسموح'; end if;
  if coalesce(s->>'endpoint', '') = '' then raise exception 'endpoint'; end if;
  insert into push_subs(endpoint, sub, device, user_id, tenant_id) values (s->>'endpoint', s, req_device(), auth.uid(), my_tenant())
  on conflict (endpoint) do update set sub = excluded.sub, device = excluded.device, user_id = excluded.user_id, tenant_id = excluded.tenant_id;
end $$;

create or replace function bayya3_log(t text, b text, g text, tid uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  insert into push_log (title, body, tag, device, txid, pushed, tenant_id) values (t, coalesce(b, ''), g, coalesce(req_device(), ''), txid_current(), false, tid);
  perform net.http_post(url := 'https://znrzvqdoomnlskululxa.supabase.co/functions/v1/push', body := '{"op":"tick"}'::jsonb, headers := '{"Content-Type":"application/json"}'::jsonb);
exception when others then null; -- الإشعار عمره ما بيوقّف البيع
end $$;
create or replace function shop_tenant(sid uuid) returns uuid language sql stable security definer set search_path = public as $$
  select tenant_id from shops where id = sid
$$;

create or replace function trg_order_log() returns trigger language plpgsql security definer set search_path = public as $$
declare its text; n int := jsonb_array_length(coalesce(new.items, '[]')); tid uuid := shop_tenant(new.shop_id);
begin
  select string_agg(coalesce(e->>'name', 'صنف') || ' ×' || coalesce(e->>'qty', '1'), '، ') into its
    from (select e from jsonb_array_elements(coalesce(new.items, '[]')) e limit 3) x;
  if n > 3 then its := its || ' و' || (n - 3) || ' غيرهم'; end if;
  if tg_op = 'INSERT' and new.status = 'done' then
    perform bayya3_log('🧾 بيع #' || new.number || ' — ' || bayya3_money(new.total),
      case new.pay_method when 'card' then '💳 فيزا' when 'debt' then '📝 دين على ' || new.customer_name else '💵 كاش' end || ' · ' || coalesce(its, ''), 'sale', tid);
  elsif tg_op = 'UPDATE' and new.status = 'cancelled' and old.status <> 'cancelled' then
    perform bayya3_log('↩️ انلغت فاتورة #' || new.number || ' — ' || bayya3_money(new.total), coalesce(its, '') || ' · البضاعة رجعت للمخزون', 'cancel', tid);
  end if;
  return null;
end $$;

create or replace function trg_ledger_log() returns trigger language plpgsql security definer set search_path = public as $$
declare cn text; tid uuid;
begin
  select c.name, shop_tenant(c.shop_id) into cn, tid from customers c where c.id = new.customer_id;
  if new.kind = 'payment' then
    perform bayya3_log('💵 تحصيل دين — ' || bayya3_money(new.amount), coalesce(cn, 'زبون') || ' دفع' || case when coalesce(new.note, '') <> '' then ' · ' || new.note else '' end, 'pay', tid);
  elsif coalesce(new.note, '') not like 'فاتورة #%' then
    perform bayya3_log('📝 دين جديد — ' || bayya3_money(new.amount), 'على ' || coalesce(cn, 'زبون') || case when coalesce(new.note, '') <> '' then ' · ' || new.note else '' end, 'debt', tid);
  end if;
  return null;
end $$;

create or replace function trg_purchase_log() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform bayya3_log('📦 مشتريات من ' || new.supplier || ' — ' || bayya3_money(new.total),
    'انضاف ' || jsonb_array_length(coalesce(new.items, '[]')) || ' صنف للمخزون · دفعت ' || bayya3_money(new.paid), 'purchase', shop_tenant(new.shop_id));
  return null;
end $$;

create or replace function trg_entry_log() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform bayya3_log(case when new.dir = 'in' then '➕ مدخلات — ' else '➖ مخرجات — ' end || bayya3_money(new.amount),
    coalesce(nullif(new.title, ''), new.kind), 'entry', shop_tenant(new.shop_id));
  return null;
end $$;

create or replace function trg_stock_log() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.stock > old.stock then
    perform bayya3_log('📥 وصل بضاعة: ' || new.name, '+' || bayya3_num(new.stock - old.stock) || ' ' || coalesce(new.unit, '') || ' · صار عندك ' || bayya3_num(new.stock), 'stock', shop_tenant(new.shop_id));
  else
    perform bayya3_log('✏️ تعديل عدد: ' || new.name, 'من ' || bayya3_num(old.stock) || ' لـ ' || bayya3_num(new.stock) || ' ' || coalesce(new.unit, ''), 'stock', shop_tenant(new.shop_id));
  end if;
  return null;
end $$;
drop function if exists bayya3_log(text, text, text);

-- إشعار لصاحب بيّاع لما جهاز جديد يستنّى تفعيل
create or replace function trg_device_new() returns trigger language plpgsql security definer set search_path = public as $$
declare tn text;
begin
  if exists (select 1 from vendors where user_id = new.user_id) then return null; end if;
  select t.name into tn from members m join tenants t on t.id = m.tenant_id where m.user_id = new.user_id;
  insert into push_log (title, body, tag, pushed, for_vendor) values ('📱 جهاز جديد بستنّى تفعيل', coalesce(tn, 'مشترك') || ' · ' || coalesce(nullif(new.label, ''), 'جهاز') || ' · الرمز ' || upper(left(replace(new.id::text, '-', ''), 6)), 'vdevice', false, true);
  perform net.http_post(url := 'https://znrzvqdoomnlskululxa.supabase.co/functions/v1/push', body := '{"op":"tick"}'::jsonb, headers := '{"Content-Type":"application/json"}'::jsonb);
  return null;
exception when others then return null;
end $$;
drop trigger if exists device_new on devices;
create trigger device_new after insert on devices for each row execute function trg_device_new();

-- صور الأصناف: أي مشترك فعّال بيقدر يرفع صور
create or replace function is_owner() returns boolean language sql stable security definer set search_path = public as $$
  select is_admin()
$$;
