-- طلبات الاشتراك من شاشة الدخول: بتوصل لحكاية إشعار وبتطلع بلوحة الشركة
create table if not exists signup_requests (
  id uuid primary key default gen_random_uuid(),
  owner_name text not null, phone text not null, email text not null default '',
  business_name text not null, business_type text not null default '',
  plan text not null default 'شهري', notes text not null default '',
  created_at timestamptz not null default now()
);
alter table signup_requests enable row level security; -- ما في وصول مباشر: بس من الدوال تحت

create or replace function request_signup(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare ph text := regexp_replace(coalesce(p->>'phone', ''), '[^0-9+]', '', 'g'); bn text := left(trim(coalesce(p->>'business_name', '')), 120); nm text := left(trim(coalesce(p->>'owner_name', '')), 120);
begin
  if nm = '' or bn = '' or length(ph) < 9 then raise exception 'عبّي الاسم واسم المحل ورقم الجوال'; end if;
  if (select count(*) from signup_requests where created_at > now() - interval '1 day') >= 50 then raise exception 'استنى شوي وجرّب كمان مرة'; end if;
  if exists (select 1 from signup_requests where phone = ph and created_at > now() - interval '10 minutes') then return jsonb_build_object('ok', true); end if;
  insert into signup_requests (owner_name, phone, email, business_name, business_type, plan, notes)
  values (nm, ph, lower(left(trim(coalesce(p->>'email', '')), 160)), bn, left(trim(coalesce(p->>'business_type', '')), 80),
          case when p->>'plan' in ('شهري', 'سنوي', 'شراء كامل') then p->>'plan' else 'شهري' end, left(coalesce(p->>'notes', ''), 500));
  insert into push_log (title, body, tag, pushed, for_vendor) values ('📝 طلب اشتراك جديد', bn || ' · ' || nm || ' · ' || ph, 'vreq', false, true);
  begin
    perform net.http_post(url := 'https://znrzvqdoomnlskululxa.supabase.co/functions/v1/push', body := '{"op":"tick"}'::jsonb, headers := '{"Content-Type":"application/json"}'::jsonb);
  exception when others then null; end;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function request_signup(jsonb) from public;
grant execute on function request_signup(jsonb) to anon, authenticated;

create or replace function v_requests() returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not is_vendor() then raise exception 'مش مسموح'; end if;
  return coalesce((select jsonb_agg(to_jsonb(r) order by r.created_at desc) from signup_requests r), '[]'::jsonb);
end $$;
create or replace function v_request_done(rid uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_vendor() then raise exception 'مش مسموح'; end if;
  delete from signup_requests where id = rid;
end $$;
revoke all on function v_requests() from public, anon;
revoke all on function v_request_done(uuid) from public, anon;
grant execute on function v_requests(), v_request_done(uuid) to authenticated;
select 'ok';
