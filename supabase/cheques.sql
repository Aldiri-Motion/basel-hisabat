-- بيّاع: الدائنين (اللي إلهم عندك) + الشيكات (إلي وعليّ)
create table if not exists creditors (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops(id) on delete cascade,
  name text not null,
  phone text not null default '',
  note text not null default '',
  created_at timestamptz not null default now()
);
create table if not exists cred_ledger (
  id uuid primary key default gen_random_uuid(),
  creditor_id uuid not null references creditors(id) on delete cascade,
  kind text not null check (kind in ('debt', 'payment')),
  amount numeric not null check (amount > 0),
  note text not null default '',
  created_at timestamptz not null default now()
);
create table if not exists cheques (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops(id) on delete cascade,
  dir text not null check (dir in ('in', 'out')),            -- in = إلي (من زبون)، out = عليّ (لدائن)
  customer_id uuid references customers(id) on delete set null,
  creditor_id uuid references creditors(id) on delete set null,
  party text not null default '',
  amount numeric not null check (amount > 0),
  number text not null default '',
  bank text not null default '',
  due_date date not null default current_date,
  status text not null default 'pending' check (status in ('pending', 'cleared', 'bounced', 'cancelled')),
  note text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists cheques_due on cheques (shop_id, status, due_date);
create index if not exists cred_ledger_c on cred_ledger (creditor_id, created_at);

alter table creditors enable row level security;
alter table cred_ledger enable row level security;
alter table cheques enable row level security;
drop policy if exists "tenant" on creditors;
drop policy if exists "tenant" on cred_ledger;
drop policy if exists "tenant" on cheques;
create policy "tenant" on creditors for all using (is_admin() and shop_id in (select my_shops())) with check (is_admin() and shop_id in (select my_shops()));
create policy "tenant" on cheques for all using (is_admin() and shop_id in (select my_shops())) with check (is_admin() and shop_id in (select my_shops()));
create policy "tenant" on cred_ledger for all
  using (is_admin() and creditor_id in (select id from creditors where shop_id in (select my_shops())))
  with check (is_admin() and creditor_id in (select id from creditors where shop_id in (select my_shops())));
grant select, insert, update, delete on creditors, cred_ledger, cheques to authenticated;

-- الإشعارات
create or replace function trg_ledger_log() returns trigger language plpgsql security definer set search_path = public as $$
declare cn text; tid uuid;
begin
  if coalesce(new.note, '') like 'شيك%' then return null; end if; -- الشيكات إلها إشعار لحالها
  select c.name, shop_tenant(c.shop_id) into cn, tid from customers c where c.id = new.customer_id;
  if new.kind = 'payment' then
    perform bayya3_log('💵 تحصيل دين — ' || bayya3_money(new.amount), coalesce(cn, 'زبون') || ' دفع' || case when coalesce(new.note, '') <> '' then ' · ' || new.note else '' end, 'pay', tid);
  elsif coalesce(new.note, '') not like 'فاتورة #%' then
    perform bayya3_log('📝 دين جديد — ' || bayya3_money(new.amount), 'على ' || coalesce(cn, 'زبون') || case when coalesce(new.note, '') <> '' then ' · ' || new.note else '' end, 'debt', tid);
  end if;
  return null;
end $$;

create or replace function trg_cred_log() returns trigger language plpgsql security definer set search_path = public as $$
declare cn text; tid uuid;
begin
  if coalesce(new.note, '') like 'شيك%' then return null; end if;
  select c.name, shop_tenant(c.shop_id) into cn, tid from creditors c where c.id = new.creditor_id;
  if new.kind = 'payment' then
    perform bayya3_log('📤 دفعت لدائن — ' || bayya3_money(new.amount), 'لـ ' || coalesce(cn, 'دائن') || case when new.note <> '' then ' · ' || new.note else '' end, 'cpay', tid);
  else
    perform bayya3_log('📕 دين جديد عليك — ' || bayya3_money(new.amount), 'لـ ' || coalesce(cn, 'دائن') || case when new.note <> '' then ' · ' || new.note else '' end, 'cdebt', tid);
  end if;
  return null;
end $$;
drop trigger if exists log_cred on cred_ledger;
create trigger log_cred after insert on cred_ledger for each row execute function trg_cred_log();

create or replace function trg_cheque_log() returns trigger language plpgsql security definer set search_path = public as $$
declare tid uuid := shop_tenant(new.shop_id); w text := case when new.dir = 'in' then 'من ' else 'لـ ' end || coalesce(nullif(new.party, ''), 'شخص');
  d text := ' · بيستحق ' || to_char(new.due_date, 'YYYY-MM-DD') || case when new.number <> '' then ' · رقم ' || new.number else '' end;
begin
  if tg_op = 'INSERT' then
    perform bayya3_log(case when new.dir = 'in' then '🏦 شيك إلك — ' else '🏦 شيك عليك — ' end || bayya3_money(new.amount), w || d, 'cheque', tid);
  elsif new.status <> old.status then
    if new.status = 'cleared' then perform bayya3_log('✅ انصرف شيك — ' || bayya3_money(new.amount), w || d, 'cheque', tid);
    elsif new.status = 'bounced' then perform bayya3_log('⛔ رجع شيك — ' || bayya3_money(new.amount), w || d || ' · المبلغ رجع عالحساب', 'cheque', tid);
    elsif new.status = 'cancelled' then perform bayya3_log('↩️ انلغى شيك — ' || bayya3_money(new.amount), w || d, 'cheque', tid);
    end if;
  end if;
  return null;
end $$;
drop trigger if exists log_cheque on cheques;
create trigger log_cheque after insert or update of status on cheques for each row execute function trg_cheque_log();
