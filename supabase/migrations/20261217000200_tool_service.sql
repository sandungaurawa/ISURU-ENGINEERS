begin;
alter table public.tools add column next_service date;
alter table public.tool_transactions
  drop constraint tool_transactions_check,
  add constraint tool_due_check check(action = 'edit' or expected_return>=event_date),
  drop constraint tool_transactions_action_check,
  add constraint tool_transactions_action_check check(action in ('register','issue','return','status','edit')),
  add column repair_cost numeric(14,2) check(repair_cost>=0),
  add column next_service date,
  add column damage_photo text check(length(damage_photo)<=300000),
  add column has_damage_photo boolean generated always as (damage_photo is not null) stored;

-- Preserve all allowed audit actions while adding the tool events.
alter table public.admin_account_audit drop constraint workshop_audit_action_check,
  add constraint workshop_audit_action_check check (action in (
    'reset_password','delete_account','login','change_password','material_created','material_updated',
    'material_deactivated','material_reactivated','material_deleted','stock_adjustment','stock_movement','job_created',
    'tool_category','tool_register','tool_issue','tool_return','tool_status','tool_edit'
  ));

create or replace function public.record_tool_event(p_actor uuid,p_data jsonb)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare
  actor record;
  before_edit jsonb;
  service_day date := (p_data->>'next_service')::date;
  cost numeric := (p_data->>'repair_cost')::numeric;
  damage text := p_data->>'damage_photo';
  asset public.tools%rowtype;
  previous public.tool_transactions%rowtype;
  operation text := p_data->>'action';
  today date := (now() at time zone 'Asia/Colombo')::date;
  day_of_event date := coalesce((p_data->>'event_date')::date,today);
  due date := (p_data->>'expected_return')::date;
  next_status text := p_data->>'status';
  new_condition text := nullif(btrim(p_data->>'condition'),'');
  title text := btrim(p_data->>'name');
  subject uuid;
  label text;
begin
  select username,role into actor from public.app_users where id=p_actor
    and role in ('admin','manager') and status='approved' and must_change_password is not true for share;
  if not found or (operation='category' and actor.role<>'admin') then
    raise exception 'Access denied' using errcode='42501';
  end if;
  if (cost is not null or damage is not null) and operation not in ('status','return') then
    raise exception 'Invalid service details' using errcode='22023';
  end if;
  if operation='category' then
    insert into public.tool_categories(name,created_by) values(title,p_actor) returning id into subject;
    label := title;
  else
    if operation='register' then
      insert into public.tools(id,name,category_id,description,image,brand,model,serial_number,location,
        purchase_date,purchase_price,condition,created_by,next_service)
      values ((p_data->>'registration_id')::uuid,title,(p_data->>'category_id')::uuid,p_data->>'description',
        p_data->>'image',p_data->>'brand',p_data->>'model',p_data->>'serial_number',p_data->>'location',
        (p_data->>'purchase_date')::date,(p_data->>'purchase_price')::numeric,coalesce(new_condition,'Good'),p_actor,service_day)
      returning * into asset;
    else
      select * into asset from public.tools where id=(p_data->>'tool_id')::uuid for update;
      if not found or asset.version is distinct from (p_data->>'version')::integer then
        raise exception 'Tool changed. Refresh and check the latest status.' using errcode='40001';
      end if;
      select * into strict previous from public.tool_transactions
        where tool_id=asset.id and version=asset.version;
      if operation='edit' then
        before_edit := to_jsonb(asset)-'image';
        if (p_data->>'purchase_date')::date>today or exists (
          select 1 from public.tool_transactions where tool_id=asset.id and action not in ('register','edit')
          and event_date < (p_data->>'purchase_date')::date
        ) then raise exception 'Invalid purchase date' using errcode='22023'; end if;
        day_of_event := today;
        update public.tools set name=title,category_id=(p_data->>'category_id')::uuid,
          description=p_data->>'description',brand=p_data->>'brand',model=p_data->>'model',
          serial_number=p_data->>'serial_number',location=p_data->>'location',
          purchase_price=(p_data->>'purchase_price')::numeric,purchase_date=(p_data->>'purchase_date')::date,
          image=coalesce(p_data->>'image',image),next_service=service_day,version=version+1
          where id=asset.id returning * into asset;
      else
      if day_of_event>today or (exists (select 1 from public.tool_transactions where tool_id=asset.id and action not in ('register','edit') and event_date>day_of_event))
         or day_of_event<asset.purchase_date or new_condition is null then
        raise exception 'Check the movement date and condition.' using errcode='22023';
      end if;
      if operation='issue' and asset.status='AVAILABLE' and next_status in ('ISSUED','AT_WORKSITE') then
        if due<day_of_event then raise exception 'Check expected return date.' using errcode='22023'; end if;
      elsif operation='return' and asset.status in ('ISSUED','AT_WORKSITE')
            and next_status in ('AVAILABLE','DAMAGED','UNDER_MAINTENANCE') then
        null;
      elsif operation='status' and asset.status<>'RETIRED'
            and next_status in ('AVAILABLE','UNDER_MAINTENANCE','DAMAGED','LOST','RETIRED')
            and (asset.status not in ('ISSUED','AT_WORKSITE') or next_status='LOST') then
        null;
      else
        raise exception 'Invalid tool movement.' using errcode='22023';
      end if;
      update public.tools set status=next_status,condition=new_condition,
        next_service=case when p_data ? 'next_service' then service_day else next_service end,version=version+1
        where id=asset.id returning * into asset;
      end if;
    end if;
    insert into public.tool_transactions(tool_id,version,action,event_date,holder,expected_return,
      prior_status,status,prior_condition,condition,notes,actor_id,actor_name,repair_cost,next_service,damage_photo)
    values(asset.id,asset.version,operation,day_of_event,
      case when operation='issue' then p_data->>'holder' when operation='return' or (operation='edit' and asset.status in ('ISSUED','AT_WORKSITE')) then previous.holder end,
      case when operation='issue' then due when operation='edit' then previous.expected_return end,previous.status,asset.status,previous.condition,asset.condition,
      p_data->>'notes',p_actor,actor.username,cost,asset.next_service,damage);
    subject := asset.id;
    label := asset.code || ' · ' || asset.name;
  end if;
  insert into public.admin_account_audit(actor_id,actor_username,target_id,target_label,action,old_values,new_values)
    values(p_actor,actor.username,subject,label,'tool_'||operation,
      case when operation='edit' then before_edit when previous.id is not null then jsonb_build_object('status',previous.status,'condition',previous.condition) end,
      case when operation='edit' then (to_jsonb(asset)-'image') || jsonb_build_object('photo_updated',p_data ? 'image') when operation='category' then jsonb_build_object('name',title)
        else jsonb_build_object('status',asset.status,'condition',asset.condition,'date',day_of_event,'version',asset.version,'next_service',asset.next_service,'repair_cost',cost,'damage_photo_attached',damage is not null) end);
  return subject;
end;
$$;
revoke all on function public.record_tool_event(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.record_tool_event(uuid,jsonb) to service_role;
commit;
