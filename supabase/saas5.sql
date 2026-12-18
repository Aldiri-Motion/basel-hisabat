-- كل مشترك إله محل واحد بس
create or replace function trg_one_shop() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from shops where tenant_id = new.tenant_id) then
    raise exception 'كل اشتراك إله محل واحد بس';
  end if;
  return new;
end $$;
drop trigger if exists one_shop on shops;
create trigger one_shop before insert on shops for each row execute function trg_one_shop();

select t.name, count(s.id) shops from tenants t left join shops s on s.tenant_id = t.id group by t.name;
