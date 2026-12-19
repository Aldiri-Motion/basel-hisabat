-- إشعار لحكاية بس لما مشترك جديد يفتح بيّاع لأول مرة (جهاز تاني لنفس المشترك: ما في إشعار)
create or replace function trg_device_new() returns trigger language plpgsql security definer set search_path = public as $$
declare t uuid; tn text;
begin
  if exists (select 1 from vendors where user_id = new.user_id) then return null; end if;
  select m.tenant_id, tt.name into t, tn from members m join tenants tt on tt.id = m.tenant_id where m.user_id = new.user_id;
  if t is null then return null; end if;
  if exists (select 1 from devices d join members m on m.user_id = d.user_id where m.tenant_id = t and d.id <> new.id) then return null; end if;
  insert into push_log (title, body, tag, pushed, for_vendor)
    values ('🎉 مشترك جديد بلّش يستعمل بيّاع', coalesce(tn, 'مشترك') || ' فتح النظام لأول مرة', 'vnew', false, true);
  perform net.http_post(url := 'https://znrzvqdoomnlskululxa.supabase.co/functions/v1/push', body := '{"op":"tick"}'::jsonb, headers := '{"Content-Type":"application/json"}'::jsonb);
  return null;
exception when others then return null;
end $$;
select 'ok';
