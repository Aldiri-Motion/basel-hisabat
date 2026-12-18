-- المشترك بيشوف تفاصيله ونظام اشتراكه بالإعدادات
create or replace function my_account() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'vendor', is_vendor(),
    'tenant', t.id, 'name', t.name, 'status', t.status, 'ends_at', t.ends_at,
    'active', t.id is not null and t.status = 'active' and t.ends_at >= current_date,
    'days_left', case when t.id is null then null else t.ends_at - current_date end,
    'business_type', t.business_type, 'owner_name', t.owner_name, 'owner_email', t.owner_email, 'phone', t.phone,
    'plan', t.plan, 'price', t.price, 'starts_at', t.starts_at)
  from (select 1) x left join tenants t on t.id = my_tenant()
$$;
grant execute on function my_account() to authenticated;
select my_account();
