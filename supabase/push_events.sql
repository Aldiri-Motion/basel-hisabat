-- بيّاع: إشعار لكل عملية (بيع، إلغاء، تحصيل، دين، مشتريات، مدخلات/مخرجات، تعديل بضاعة)
alter table push_log add column if not exists device text not null default '';
alter table push_log add column if not exists txid bigint;
alter table push_log add column if not exists pushed boolean not null default true;
create index if not exists push_log_pending on push_log (pushed) where not pushed;

create or replace function bayya3_money(n numeric) returns text language sql immutable as $$
  select trim(trailing '.' from trim(trailing '0' from to_char(round(coalesce(n, 0), 2), 'FM9999999990.00'))) || ' ₪'
$$;

create or replace function bayya3_num(n numeric) returns text language sql immutable as $$
  select trim(trailing '.' from trim(trailing '0' from to_char(coalesce(n, 0), 'FM9999999990.000')))
$$;

-- بيسجّل العملية وبيصحّي دالة الإشعارات (بعد ما تنحفظ العملية)
create or replace function bayya3_log(t text, b text, g text) returns void language plpgsql security definer set search_path = public as $$
begin
  insert into push_log (title, body, tag, device, txid, pushed) values (t, coalesce(b, ''), g, coalesce(req_device(), ''), txid_current(), false);
  perform net.http_post(url := 'https://znrzvqdoomnlskululxa.supabase.co/functions/v1/push', body := '{"op":"tick"}'::jsonb, headers := '{"Content-Type":"application/json"}'::jsonb);
exception when others then null; -- الإشعار عمره ما بيوقّف البيع
end $$;

create or replace function trg_order_log() returns trigger language plpgsql security definer set search_path = public as $$
declare its text; n int := jsonb_array_length(coalesce(new.items, '[]'));
begin
  select string_agg(coalesce(e->>'name', 'صنف') || ' ×' || coalesce(e->>'qty', '1'), '، ') into its
    from (select e from jsonb_array_elements(coalesce(new.items, '[]')) e limit 3) x;
  if n > 3 then its := its || ' و' || (n - 3) || ' غيرهم'; end if;
  if tg_op = 'INSERT' and new.status = 'done' then
    perform bayya3_log('🧾 بيع #' || new.number || ' — ' || bayya3_money(new.total),
      case new.pay_method when 'card' then '💳 فيزا' when 'debt' then '📝 دين على ' || new.customer_name else '💵 كاش' end || ' · ' || coalesce(its, ''), 'sale');
  elsif tg_op = 'UPDATE' and new.status = 'cancelled' and old.status <> 'cancelled' then
    perform bayya3_log('↩️ انلغت فاتورة #' || new.number || ' — ' || bayya3_money(new.total), coalesce(its, '') || ' · البضاعة رجعت للمخزون', 'cancel');
  end if;
  return null;
end $$;
drop trigger if exists log_orders on orders;
create trigger log_orders after insert or update of status on orders for each row execute function trg_order_log();

create or replace function trg_ledger_log() returns trigger language plpgsql security definer set search_path = public as $$
declare cn text;
begin
  select name into cn from customers where id = new.customer_id;
  if new.kind = 'payment' then
    perform bayya3_log('💵 تحصيل دين — ' || bayya3_money(new.amount), coalesce(cn, 'زبون') || ' دفع' || case when coalesce(new.note, '') <> '' then ' · ' || new.note else '' end, 'pay');
  elsif coalesce(new.note, '') not like 'فاتورة #%' then -- ديون الفواتير بتطلع مع إشعار البيع
    perform bayya3_log('📝 دين جديد — ' || bayya3_money(new.amount), 'على ' || coalesce(cn, 'زبون') || case when coalesce(new.note, '') <> '' then ' · ' || new.note else '' end, 'debt');
  end if;
  return null;
end $$;
drop trigger if exists log_ledger on ledger;
create trigger log_ledger after insert on ledger for each row execute function trg_ledger_log();

create or replace function trg_purchase_log() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform bayya3_log('📦 مشتريات من ' || new.supplier || ' — ' || bayya3_money(new.total),
    'انضاف ' || jsonb_array_length(coalesce(new.items, '[]')) || ' صنف للمخزون · دفعت ' || bayya3_money(new.paid), 'purchase');
  return null;
end $$;
drop trigger if exists log_purchases on purchases;
create trigger log_purchases after insert on purchases for each row execute function trg_purchase_log();

create or replace function trg_entry_log() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform bayya3_log(case when new.dir = 'in' then '➕ مدخلات — ' else '➖ مخرجات — ' end || bayya3_money(new.amount),
    coalesce(nullif(new.title, ''), new.kind), 'entry');
  return null;
end $$;
drop trigger if exists log_entries on entries;
create trigger log_entries after insert on entries for each row execute function trg_entry_log();

-- تغيير عدد البضاعة باليد (وصل / تعديل). إذا كان جزء من بيع أو إلغاء أو مشتريات، الدالة بتشيله عشان ما يتكرر
create or replace function trg_stock_log() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.stock > old.stock then
    perform bayya3_log('📥 وصل بضاعة: ' || new.name, '+' || bayya3_num(new.stock - old.stock) || ' ' || coalesce(new.unit, '') || ' · صار عندك ' || bayya3_num(new.stock), 'stock');
  else
    perform bayya3_log('✏️ تعديل عدد: ' || new.name, 'من ' || bayya3_num(old.stock) || ' لـ ' || bayya3_num(new.stock) || ' ' || coalesce(new.unit, ''), 'stock');
  end if;
  return null;
end $$;
drop trigger if exists log_stock on products;
create trigger log_stock after update of stock on products for each row when (new.stock is distinct from old.stock) execute function trg_stock_log();
