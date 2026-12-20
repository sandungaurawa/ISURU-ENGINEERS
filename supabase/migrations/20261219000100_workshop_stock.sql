begin;

-- Existing stock enters through the same stock ledger, without creating an expense.
alter table public.inventory_transactions add column is_opening boolean not null default false;
alter table public.inventory_items add column opening_piece boolean not null default false;
alter table public.products add column stock_rack text;

create function public.receive_workshop_stock(p_supplier_id uuid,p_reference_number text,p_notes text,
  p_created_by uuid,p_lines jsonb,p_rack text,p_opening boolean,p_piece boolean)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare receipt uuid;
begin
  if length(p_rack)>80 or (p_piece and not p_opening) then
    raise exception 'Check storage or opening stock.' using errcode='22023';
  end if;
  if p_piece and exists(select 1 from jsonb_array_elements(p_lines) l join products p on p.id=(l->>'product_id')::uuid
      where p.tracking_method<>'INDIVIDUAL' or l->>'length' is null) then
    raise exception 'Enter a length for each existing cut piece.' using errcode='22023';
  end if;
  if exists(select 1 from jsonb_array_elements(p_lines) l where l ? 'purchase_unit') then
    receipt:=post_pack_receipt(p_supplier_id,p_reference_number,p_notes,p_created_by,p_lines);
  else
    receipt:=post_material_receipt(p_supplier_id,p_reference_number,p_notes,p_created_by,p_lines);
  end if;
  if p_opening then update inventory_transactions set is_opening=true where id=receipt; end if;
  update inventory_items set location=coalesce(nullif(btrim(p_rack),''),location),opening_piece=p_piece
    where id in (select inventory_item_id from inventory_transaction_items where transaction_id=receipt);
  if nullif(btrim(p_rack),'') is not null then
    update products set stock_rack=btrim(p_rack) where tracking_method='BULK'
      and id in (select product_id from inventory_transaction_items where transaction_id=receipt);
  end if;
  return receipt;
end $$;

-- Follow each offcut back to its original receipt. Never guess a supplier.
create function public.stock_sources(p_ids uuid[])
returns table(piece_id uuid,source text,opening_piece boolean)
language sql stable security definer set search_path=public,pg_temp as $$
  with recursive lineage as (
    select i.id piece,i.id,i.parent_item_id,i.opening_piece from inventory_items i where i.id=any(p_ids)
    union
    select l.piece,i.id,i.parent_item_id,l.opening_piece from lineage l join inventory_items i on i.id=l.parent_item_id
  )
  select l.piece,concat_ws(' · ',case when t.is_opening then 'Opening stock' end,s.name,t.reference_number,t.transaction_code),l.opening_piece
  from lineage l left join inventory_transaction_items ti on ti.inventory_item_id=l.id and ti.movement_type='IN'
  left join inventory_transactions t on t.id=ti.transaction_id and t.transaction_type='RECEIPT'
  left join suppliers s on s.id=t.supplier_id
  where l.parent_item_id is null and (t.id is not null or ti.id is null)
$$;

-- One request, one transaction. Existing posting routines retain their audit and reservation checks.
create table public.workshop_usage_requests(
 id uuid primary key, actor uuid not null, payload jsonb not null, issue_id uuid, created_at timestamptz default now()
);
alter table public.workshop_usage_requests enable row level security;
revoke all on public.workshop_usage_requests from public,anon,authenticated;
create function public.use_workshop_stock(p_actor uuid,p_request uuid,p_data jsonb)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare
  product uuid:=(p_data->>'product')::uuid;
  job uuid:=(p_data->>'job')::uuid;
  pieces jsonb:=p_data->'pieces';
  line jsonb;
  issued uuid;
  cutting uuid;
  part jsonb;
  cuts numeric[];
  details jsonb;
  source_id uuid;
  remnant uuid;
  rack text;
  request_row workshop_usage_requests%rowtype;
begin
  if not exists(select 1 from app_users where id=p_actor and role in ('manager','admin') and status='approved' and must_change_password is not true) then
    raise exception 'Access denied' using errcode='42501';
  end if;
  insert into workshop_usage_requests(id,actor,payload) values(p_request,p_actor,p_data) on conflict do nothing;
  if not found then
    select * into strict request_row from workshop_usage_requests where id=p_request;
    if request_row.actor<>p_actor or request_row.payload<>p_data then
      raise exception 'Request changed. Refresh stock.' using errcode='22023';
    end if;
    return request_row.issue_id;
  end if;
  if pieces is null then
    line:=jsonb_build_object('product_id',product,'quantity',p_data->'quantity');
  else
    if jsonb_array_length(pieces) not between 1 and 100 then raise exception 'Select 1 to 100 pieces.' using errcode='22023'; end if;
    line:=jsonb_build_object('product_id',product,'inventory_item_ids',(select jsonb_agg(x->'id') from jsonb_array_elements(pieces) x));
  end if;
  issued:=post_material_issue(job,null,'Workshop use',p_actor,jsonb_build_array(line));
  for part in select value from jsonb_array_elements(pieces) loop
    source_id:=(part->>'id')::uuid;
    if part ? 'cuts' then
      select location into strict rack from inventory_items where id=source_id and product_id=product
        and current_length=(part->>'length')::numeric and length_unit=part->>'unit';
      cuts:=array(select value::numeric from jsonb_array_elements_text(part->'cuts'));
      cutting:=post_material_cut(issued,source_id,cuts,left(part->>'note',1900),p_actor);
      select resulting_offcut_item_id into strict remnant from inventory_cut_batches where transaction_id=cutting;
      if part ? 'scrapKg' then
        if remnant is null then raise exception 'No remainder to scrap.' using errcode='22023'; end if;
        perform record_material_scrap(product,(part->>'scrapKg')::numeric,0,null,remnant,null,null,'Workshop cut remainder',p_actor);
      elsif remnant is not null then
        update inventory_items set location=rack where id=remnant;
      end if;
    end if;
  end loop;
  select jsonb_agg(jsonb_build_object('issue_item_id',i.id,'quantity',i.quantity)) into details
    from inventory_transaction_items i where i.transaction_id=issued and not exists(
      select 1 from jsonb_array_elements(pieces) x where (x->>'id')::uuid=i.inventory_item_id and x ? 'cuts');
  if details is not null then perform post_material_usage(issued,'Workshop use',p_actor,details); end if;
  update workshop_usage_requests set issue_id=issued where id=p_request;
  return issued;
end $$;
revoke all on function public.receive_workshop_stock(uuid,text,text,uuid,jsonb,text,boolean,boolean),public.stock_sources(uuid[]),public.use_workshop_stock(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.receive_workshop_stock(uuid,text,text,uuid,jsonb,text,boolean,boolean),public.stock_sources(uuid[]),public.use_workshop_stock(uuid,uuid,jsonb) to service_role;
commit;
