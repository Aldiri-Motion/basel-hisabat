-- بيع فرط وبيع بالمبلغ
-- mode = 'loose': بيع بالحبة من صنف بينباع بالباكيت (مثلًا سيجارة من باكيت فيه ٢٠). السعر والعدد من extra.loose للصنف (مش من الجهاز)
-- mode = 'amount': الزبون بيقول «بعشرة»: الكمية = المبلغ ÷ سعر الوحدة (مثلًا معسل بالكيلو)
-- كل سطر فيه pn = كم حبة بالوحدة الأساسية، عشان الإلغاء والمرتجع يرجّعوا المخزون صح
create or replace function pos_sale(p jsonb) returns orders language plpgsql set search_path = public as $$
declare
  it jsonb; pr products%rowtype; q numeric; lines jsonb := '[]'; sub numeric := 0; disc numeric;
  cu customers%rowtype; sid uuid := nullif(p->>'shop_id', '')::uuid;
  meth text := case p->>'method' when 'debt' then 'debt' when 'card' then 'card' else 'cash' end; o orders%rowtype;
  d date := nullif(p->>'day', '')::date; at timestamptz := now();
  pn numeric; lp numeric; a numeric;
begin
  if not is_admin() then raise exception 'مش مسموح'; end if;
  if sid is null then raise exception 'اختار المحل'; end if;
  if jsonb_array_length(coalesce(p->'items', '[]')) = 0 then raise exception 'الفاتورة فاضية'; end if;
  if d is not null and d <> current_date then at := d + time '20:00'; end if;
  if meth = 'debt' then
    select * into cu from customers where id = nullif(p->>'customer_id', '')::uuid and shop_id = sid;
    if not found then raise exception 'اختار الزبون اللي بدو ياخد دين'; end if;
  end if;
  for it in select * from jsonb_array_elements(p->'items') loop
    select * into pr from products where id = (it->>'product_id')::uuid and shop_id = sid for update;
    if not found then raise exception 'صنف مش من هاد المحل'; end if;
    if it->>'mode' = 'loose' then
      pn := nullif(pr.extra->'loose'->>'n', '')::numeric; lp := nullif(pr.extra->'loose'->>'price', '')::numeric;
      if pn is null or pn <= 1 or lp is null or lp <= 0 then raise exception 'الصنف «%» ما إله بيع فرط', pr.name; end if;
      q := greatest(1, round(coalesce((it->>'qty')::numeric, 1)));
      update products set stock = stock - q / pn where id = pr.id;
      lines := lines || jsonb_build_object('product_id', pr.id, 'name', pr.name, 'unit', coalesce(nullif(pr.extra->'loose'->>'u', ''), 'حبة'), 'price', lp, 'cost', round(pr.cost / pn, 4), 'qty', q, 'pn', pn);
      sub := sub + lp * q;
    elsif it->>'mode' = 'amount' then
      a := round(coalesce((it->>'amount')::numeric, 0), 2);
      if a <= 0 then raise exception 'اكتب المبلغ'; end if;
      if pr.price <= 0 then raise exception 'الصنف «%» ما إله سعر', pr.name; end if;
      q := round(a / pr.price, 6);
      update products set stock = stock - q where id = pr.id;
      lines := lines || jsonb_build_object('product_id', pr.id, 'name', pr.name, 'unit', pr.unit, 'price', pr.price, 'cost', pr.cost, 'qty', q, 'amt', a);
      sub := sub + a;
    else
      q := round(greatest(0.001, coalesce((it->>'qty')::numeric, 1)), 3);
      update products set stock = stock - q where id = pr.id;
      lines := lines || jsonb_build_object('product_id', pr.id, 'name', pr.name, 'unit', pr.unit, 'price', pr.price, 'cost', pr.cost, 'qty', q);
      sub := sub + pr.price * q;
    end if;
  end loop;
  sub := round(sub, 2);
  disc := least(sub, greatest(0, coalesce((p->>'discount')::numeric, 0)));
  insert into orders (shop_id, customer_name, phone, customer_id, items, subtotal, discount, total, pay_method, source, created_at)
  values (sid, coalesce(cu.name, 'زبون المحل'), coalesce(cu.phone, ''), cu.id, lines, sub, disc, sub - disc, meth,
          case when p->>'source' = 'daily' then 'daily' else 'pos' end, at)
  returning * into o;
  if meth = 'debt' then
    insert into ledger (customer_id, kind, amount, note, created_at) values (cu.id, 'debt', o.total, 'فاتورة #' || o.number, o.created_at);
  end if;
  return o;
end $$;
grant execute on function pos_sale(jsonb) to authenticated;

create or replace function cancel_sale(oid uuid) returns void language plpgsql set search_path = public as $$
declare o orders%rowtype; it jsonb;
begin
  if not is_admin() then raise exception 'مش مسموح'; end if;
  select * into o from orders where id = oid for update;
  if not found or o.status = 'cancelled' then return; end if;
  for it in select * from jsonb_array_elements(o.items) loop
    update products set stock = stock + (it->>'qty')::numeric / coalesce(nullif(it->>'pn', '')::numeric, 1) where id = (it->>'product_id')::uuid;
  end loop;
  if o.pay_method = 'debt' then delete from ledger where customer_id = o.customer_id and note = 'فاتورة #' || o.number; end if;
  update orders set status = 'cancelled' where id = oid;
end $$;
grant execute on function cancel_sale(uuid) to authenticated;
select 'ok';
