-- (v2: بيراعي pn للبيع الفرط)
-- مرتجع: ترجيع صنف (أو أكتر) من فاتورة. الكمية بترجع للبضاعة، والفاتورة بتنقص، وإذا كانت دين بينقص دين الزبون
create or replace function return_items(oid uuid, its jsonb) returns jsonb language plpgsql security invoker set search_path = public as $$
declare o orders%rowtype; it jsonb; arr jsonb; i int; q numeric; cur numeric; pr numeric; gross numeric := 0; refund numeric; ratio numeric; newsub numeric; newtot numeric; led ledger%rowtype;
begin
  if not is_admin() then raise exception 'مش مسموح'; end if;
  select * into o from orders where id = oid for update;
  if not found then raise exception 'الفاتورة مش موجودة'; end if;
  if o.status = 'cancelled' then raise exception 'الفاتورة ملغية'; end if;
  arr := o.items;
  for it in select * from jsonb_array_elements(coalesce(its, '[]'::jsonb)) loop
    q := round(coalesce((it->>'qty')::numeric, 0), 3);
    continue when q <= 0;
    i := null;
    select (x.ord - 1)::int into i from jsonb_array_elements(arr) with ordinality x(v, ord) where x.v->>'product_id' = it->>'product_id' limit 1;
    if i is null then raise exception 'الصنف مش بهاي الفاتورة'; end if;
    cur := (arr->i->>'qty')::numeric; pr := (arr->i->>'price')::numeric;
    if q > cur then raise exception 'بترجّع أكتر من اللي انباع'; end if;
    arr := jsonb_set(arr, array[i::text], (arr->i) || jsonb_build_object('qty', round(cur - q, 3), 'ret', round(coalesce((arr->i->>'ret')::numeric, 0) + q, 3)));
    update products set stock = stock + q / coalesce(nullif(arr->i->>'pn', '')::numeric, 1) where id = (it->>'product_id')::uuid;
    gross := gross + pr * q;
  end loop;
  if gross <= 0 then raise exception 'اختار شو بدك ترجّع'; end if;
  ratio := case when o.subtotal > 0 then o.total / o.subtotal else 1 end;
  refund := least(o.total, round(gross * ratio, 2));
  newsub := greatest(round(o.subtotal - gross, 2), 0); newtot := greatest(round(o.total - refund, 2), 0);
  update orders set items = arr, subtotal = newsub, total = newtot, discount = greatest(round(newsub - newtot, 2), 0),
    status = case when (select coalesce(sum((v->>'qty')::numeric), 0) from jsonb_array_elements(arr) v) <= 0 then 'cancelled' else status end
  where id = oid;
  if o.pay_method = 'debt' and o.customer_id is not null then
    select * into led from ledger where customer_id = o.customer_id and kind = 'debt' and note = 'فاتورة #' || o.number order by created_at limit 1 for update;
    if found then
      if led.amount - refund <= 0.004 then delete from ledger where id = led.id; else update ledger set amount = round(led.amount - refund, 2) where id = led.id; end if;
    end if;
  end if;
  return jsonb_build_object('refund', refund, 'method', o.pay_method, 'number', o.number);
end $$;
revoke all on function return_items(uuid, jsonb) from public, anon;
grant execute on function return_items(uuid, jsonb) to authenticated;
select 'ok';
