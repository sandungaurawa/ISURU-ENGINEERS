begin;

alter table public.products
  add column purchase_unit text,
  add column units_per_purchase numeric not null default 1,
  add column purchase_price numeric,
  add constraint valid_purchase_unit check (
    (purchase_unit is null and units_per_purchase = 1 and purchase_price is null)
    or (purchase_unit is not null and tracking_method = 'BULK'
      and purchase_price is not null and purchase_price between 0 and 1000000000000
      and units_per_purchase between 0.001 and 10000000
      and units_per_purchase = round(units_per_purchase, 3)
      and ((unit = 'Piece' and purchase_unit in ('Packet','Box')
              and units_per_purchase = trunc(units_per_purchase))
        or (unit = 'Kg' and purchase_unit in ('Packet','Bag'))
        or (unit = 'Litre' and purchase_unit in ('Tin','Bottle'))))
  );

-- Reject partial pieces in the stock ledger, including API submissions.
create function public.check_pack_pieces() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare
  qty numeric;
begin
  if tg_table_name = 'inventory_reservation_items' then
    qty := new.remaining_quantity;
  else
    qty := new.quantity;
  end if;
  if qty <> trunc(qty) and exists (
    select 1 from public.products where id = new.product_id
      and unit = 'Piece' and purchase_unit is not null
  ) then
    raise exception 'Enter a whole number of pieces.' using errcode='22023';
  end if;
  return new;
end;
$$;
create trigger check_pack_movement before insert on public.inventory_transaction_items
  for each row execute function public.check_pack_pieces();
create trigger check_pack_usage before insert on public.material_usage_items
  for each row execute function public.check_pack_pieces();
create trigger check_pack_reservation before insert or update on public.inventory_reservation_items
  for each row execute function public.check_pack_pieces();

-- Keep the existing stock ledger and issue costing in stock units.
create function public.post_pack_receipt(
  p_supplier_id uuid, p_reference_number text, p_notes text,
  p_created_by uuid, p_lines jsonb
) returns uuid language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  line jsonb;
  product public.products%rowtype;
  converted jsonb := '[]';
  packs numeric;
  price numeric;
  cost numeric;
begin
  for line in select value from jsonb_array_elements(p_lines) order by value->>'product_id' loop
    if line ? 'purchase_unit' then
      select * into product from public.products
        where id = (line->>'product_id')::uuid and is_active for update;
      packs := (line->>'quantity')::numeric;
      price := (line->>'unit_cost')::numeric;
      if not found or product.tracking_method <> 'BULK' or product.purchase_unit is null
        or product.purchase_unit is distinct from (line->>'purchase_unit')
        or product.units_per_purchase is distinct from (line->>'units_per_purchase')::numeric
        or product.unit is distinct from (line->>'stock_unit')
        or packs is null or packs <= 0 or packs <> trunc(packs)
        or price is null or price < 0 then
        raise exception 'Check the package quantity and reload the material settings.' using errcode='22023';
      end if;
      cost := round(price / product.units_per_purchase, 8);
      update public.products set cost_price = cost, purchase_price = price
        where id = product.id and (cost_price is distinct from cost or purchase_price is distinct from price);
      line := line || jsonb_build_object(
        'quantity', packs * product.units_per_purchase, 'unit_cost', cost,
        'notes', format('%s %s × %s %s @ LKR %s / %s', packs, product.purchase_unit,
          product.units_per_purchase, product.unit, price, product.purchase_unit));
    end if;
    converted := converted || jsonb_build_array(line);
  end loop;
  return public.post_material_receipt(p_supplier_id,p_reference_number,p_notes,p_created_by,converted);
end;
$$;

revoke all on function public.post_pack_receipt(uuid,text,text,uuid,jsonb) from public, anon, authenticated;
grant execute on function public.post_pack_receipt(uuid,text,text,uuid,jsonb) to service_role;

commit;
