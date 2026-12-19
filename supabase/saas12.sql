-- خانات إضافية للصنف حسب نوع المحل (رقم القطعة، الاسم العلمي، التشغيلة، المقاس…)
alter table products add column if not exists extra jsonb not null default '{}'::jsonb;
select count(*) from information_schema.columns where table_name = 'products' and column_name = 'extra';
