-- فهارس: البحث بيضل سريع لو صار عند كل محل آلاف الفواتير
do $$
declare ix text;
begin
  foreach ix in array array[
    'create index if not exists ix_orders_shop_time on orders (shop_id, created_at desc)',
    'create index if not exists ix_orders_customer on orders (customer_id)',
    'create index if not exists ix_entries_shop_day on entries (shop_id, day desc)',
    'create index if not exists ix_purchases_shop_time on purchases (shop_id, created_at desc)',
    'create index if not exists ix_ledger_customer on ledger (customer_id, created_at)',
    'create index if not exists ix_customers_shop on customers (shop_id)',
    'create index if not exists ix_products_shop on products (shop_id)',
    'create index if not exists ix_categories_shop on categories (shop_id)',
    'create index if not exists ix_creditors_shop on creditors (shop_id)',
    'create index if not exists ix_cred_ledger_creditor on cred_ledger (creditor_id, created_at)',
    'create index if not exists ix_cheques_shop_due on cheques (shop_id, due_date)',
    'create index if not exists ix_shops_tenant on shops (tenant_id)',
    'create index if not exists ix_members_tenant on members (tenant_id)',
    'create index if not exists ix_push_log_pending on push_log (pushed, id) where pushed = false',
    'create index if not exists ix_push_log_tenant on push_log (tenant_id, id desc)'
  ] loop
    begin execute ix; exception when others then raise notice 'skip: % (%)', ix, sqlerrm; end;
  end loop;
end $$;
select count(*) as indexes from pg_indexes where schemaname = 'public' and indexname like 'ix\_%';
