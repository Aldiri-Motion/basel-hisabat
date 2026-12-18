-- سجل الإشعارات: تطبيق الأندرويد بيسحب منه بالخلفية
create table if not exists push_log (id bigserial primary key, title text not null, body text not null default '', tag text not null default '', created_at timestamptz not null default now());
alter table push_log enable row level security;
