-- قائمة الإشعارات (الجرس): كل محل بيشوف إشعاراته هو بس، وحكاية بيشوف إشعارات الشركة
create or replace function my_notifs(lim int default 50) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x order by x.id desc), '[]'::jsonb) from (
    select id, title, body, tag, created_at from push_log
    where case when my_tenant() is null then is_vendor() and coalesce(for_vendor, false)
               else tenant_id = my_tenant() and not coalesce(for_vendor, false) and is_admin() end
    order by id desc limit least(coalesce(lim, 50), 100)
  ) x
$$;
revoke all on function my_notifs(int) from public, anon;
grant execute on function my_notifs(int) to authenticated;
select 'ok';
