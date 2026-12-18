-- بيّاع: إشعارات حتى لو التطبيق مسكّر
create table if not exists push_subs (endpoint text primary key, sub jsonb not null, device text, user_id uuid, created_at timestamptz not null default now());
create table if not exists push_state (k text primary key, v jsonb);
create table if not exists push_prod (product_id uuid primary key references products(id) on delete cascade, level text not null);
alter table push_subs enable row level security;
alter table push_state enable row level security;
alter table push_prod enable row level security;

create or replace function push_save(s jsonb) returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'غير مسموح'; end if;
  if coalesce(s->>'endpoint', '') = '' then raise exception 'endpoint'; end if;
  insert into push_subs(endpoint, sub, device, user_id) values (s->>'endpoint', s, req_device(), auth.uid())
  on conflict (endpoint) do update set sub = excluded.sub, device = excluded.device, user_id = excluded.user_id;
end $$;
create or replace function push_remove(ep text) returns void language sql security definer set search_path = public as $$
  delete from push_subs where endpoint = ep and user_id = auth.uid();
$$;
revoke all on function push_save(jsonb) from public, anon;
revoke all on function push_remove(text) from public, anon;
grant execute on function push_save(jsonb) to authenticated;
grant execute on function push_remove(text) to authenticated;

create extension if not exists pg_net;
create extension if not exists pg_cron;

create or replace function push_kick() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform net.http_post(url := 'https://znrzvqdoomnlskululxa.supabase.co/functions/v1/push', body := '{"op":"tick"}'::jsonb, headers := '{"Content-Type":"application/json"}'::jsonb);
  return null;
end $$;
drop trigger if exists push_new on products;
create trigger push_new after insert on products for each statement execute function push_kick();
drop trigger if exists push_low on products;
create trigger push_low after update of stock on products for each row
  when (new.stock <= 5 and new.stock < old.stock and (old.stock > 5 or (old.stock > 0 and new.stock <= 0)))
  execute function push_kick();

select cron.unschedule('bayya3-push') where exists (select 1 from cron.job where jobname = 'bayya3-push');
select cron.schedule('bayya3-push', '*/15 * * * *', $c$select net.http_post(url := 'https://znrzvqdoomnlskululxa.supabase.co/functions/v1/push', body := '{"op":"tick"}'::jsonb, headers := '{"Content-Type":"application/json"}'::jsonb)$c$);
