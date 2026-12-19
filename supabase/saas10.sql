-- حذف مشترك نهائيًا مع كل بياناته (بتشتغل بس من دالة admin بمفتاح السيرفر)
create or replace function admin_tenant_purge(tid uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare sids uuid[]; uids uuid[]; r record; pass int; bad int;
begin
  if not exists (select 1 from tenants where id = tid) then raise exception 'المشترك مش موجود'; end if;
  select coalesce(array_agg(id), '{}') into sids from shops where tenant_id = tid;
  select coalesce(array_agg(m.user_id), '{}') into uids from members m where m.tenant_id = tid and not exists (select 1 from vendors v where v.user_id = m.user_id);
  -- كل الجداول اللي فيها shop_id، بالترتيب اللي بتسمح فيه الروابط
  for pass in 1..8 loop
    bad := 0;
    for r in select c.table_name from information_schema.columns c join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name and t.table_type = 'BASE TABLE'
             where c.table_schema = 'public' and c.column_name = 'shop_id' and c.table_name <> 'shops' loop
      begin
        execute format('delete from %I where shop_id = any($1)', r.table_name) using sids;
      exception when foreign_key_violation then bad := bad + 1; end;
    end loop;
    exit when bad = 0;
  end loop;
  delete from push_log where tenant_id = tid;
  delete from push_subs where tenant_id = tid or user_id = any(uids);
  delete from devices where user_id = any(uids);
  delete from settings where tenant_id = tid;
  delete from shops where tenant_id = tid;
  delete from members where tenant_id = tid;
  delete from tenants where id = tid;
  return to_jsonb(uids);
end $$;
revoke all on function admin_tenant_purge(uuid) from public, anon, authenticated;
grant execute on function admin_tenant_purge(uuid) to service_role;
select 'ok';
