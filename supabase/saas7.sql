-- آخر جهاز بيدخل بكلمة السر هو اللي بيشتغل، والقديم بيتسكّر لحاله (بدون كود ولا تفعيل)
create or replace function device_takeover(lbl text) returns jsonb language plpgsql security definer set search_path = public as $$
declare dv text := req_device(); t uuid := my_tenant(); mx int; r devices%rowtype;
begin
  if auth.uid() is null then raise exception 'سجّل دخول'; end if;
  if is_vendor() or length(coalesce(dv, '')) < 8 or t is null then return jsonb_build_object('ok', true); end if;
  insert into devices (user_id, device_id, label) values (auth.uid(), dv, left(coalesce(lbl, ''), 80))
    on conflict (user_id, device_id) do update set last_seen = now(),
      label = case when excluded.label <> '' then excluded.label else devices.label end
    returning * into r;
  select coalesce(max_devices, 1) into mx from tenants where id = t;
  update devices set approved = false where id in (
    select d.id from devices d join members m on m.user_id = d.user_id
    where m.tenant_id = t and d.approved and d.id <> r.id and not exists (select 1 from vendors v where v.user_id = d.user_id)
    order by d.last_seen desc nulls last offset greatest(mx - 1, 0));
  update devices set approved = true, last_seen = now() where id = r.id;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function device_takeover(text) from public, anon;
grant execute on function device_takeover(text) to authenticated;

-- ما عاد في «جهاز بستنّى تفعيل» لحكاية
create or replace function trg_device_new() returns trigger language plpgsql security definer set search_path = public as $$
begin return null; end $$;

select proname from pg_proc where proname in ('device_takeover', 'trg_device_new');
