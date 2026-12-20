begin;

create table public.tool_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 80),
  created_by uuid references public.app_users(id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index tool_category_names on public.tool_categories(lower(btrim(name)));

create table public.tools (
  id uuid primary key default gen_random_uuid(),
  code text generated always as ('TL-' || upper(left(id::text,8))) stored unique,
  name text not null check (length(btrim(name)) between 1 and 120),
  category_id uuid not null references public.tool_categories(id),
  description text, image text check (length(image)<=300000),
  brand text, model text, serial_number text, location text,
  purchase_date date, purchase_price numeric(14,2) check (purchase_price>=0),
  status text not null default 'AVAILABLE' check (status in
    ('AVAILABLE','ISSUED','AT_WORKSITE','UNDER_MAINTENANCE','DAMAGED','LOST','RETIRED')),
  condition text not null default 'Good',
  version integer not null default 1,
  created_by uuid references public.app_users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.tool_transactions (
  id bigint generated always as identity primary key,
  tool_id uuid not null references public.tools(id),
  version integer not null,
  action text not null check (action in ('register','issue','return','status')),
  event_date date not null,
  holder text, expected_return date check (expected_return>=event_date),
  prior_status text, status text not null,
  prior_condition text, condition text not null,
  -- Keep the actor snapshot even after account deletion. The RPC validates the actor.
  notes text, actor_id uuid not null,
  actor_name text not null, created_at timestamptz not null default clock_timestamp(),
  unique(tool_id,version)
);

alter table public.tool_categories enable row level security;
alter table public.tools enable row level security;
alter table public.tool_transactions enable row level security;
revoke all on public.tool_categories, public.tools, public.tool_transactions from public,anon,authenticated,service_role;
grant select on public.tool_categories, public.tools, public.tool_transactions to service_role;

-- Preserve all allowed audit actions while adding the tool events.
alter table public.admin_account_audit drop constraint workshop_audit_action_check,
  add constraint workshop_audit_action_check check (action in (
    'reset_password','delete_account','login','change_password','material_created','material_updated',
    'material_deactivated','material_reactivated','material_deleted','stock_adjustment','stock_movement','job_created',
    'tool_category','tool_register','tool_issue','tool_return','tool_status'
  ));

create function public.record_tool_event(p_actor uuid,p_data jsonb)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare
  actor record;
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
  if operation='category' then
    insert into public.tool_categories(name,created_by) values(title,p_actor) returning id into subject;
    label := title;
  else
    if operation='register' then
      insert into public.tools(id,name,category_id,description,image,brand,model,serial_number,location,
        purchase_date,purchase_price,condition,created_by)
      values ((p_data->>'registration_id')::uuid,title,(p_data->>'category_id')::uuid,p_data->>'description',
        p_data->>'image',p_data->>'brand',p_data->>'model',p_data->>'serial_number',p_data->>'location',
        (p_data->>'purchase_date')::date,(p_data->>'purchase_price')::numeric,coalesce(new_condition,'Good'),p_actor)
      returning * into asset;
    else
      select * into asset from public.tools where id=(p_data->>'tool_id')::uuid for update;
      if not found or asset.version is distinct from (p_data->>'version')::integer then
        raise exception 'Tool changed. Refresh and check the latest status.' using errcode='40001';
      end if;
      select * into strict previous from public.tool_transactions
        where tool_id=asset.id and version=asset.version;
      if day_of_event>today or (previous.action<>'register' and day_of_event<previous.event_date)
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
      update public.tools set status=next_status,condition=new_condition,version=version+1
        where id=asset.id returning * into asset;
    end if;
    insert into public.tool_transactions(tool_id,version,action,event_date,holder,expected_return,
      prior_status,status,prior_condition,condition,notes,actor_id,actor_name)
    values(asset.id,asset.version,operation,day_of_event,
      case when operation='issue' then p_data->>'holder' when operation='return' then previous.holder end,
      case when operation='issue' then due end,previous.status,asset.status,previous.condition,asset.condition,
      p_data->>'notes',p_actor,actor.username);
    subject := asset.id;
    label := asset.code || ' · ' || asset.name;
  end if;
  insert into public.admin_account_audit(actor_id,actor_username,target_id,target_label,action,old_values,new_values)
    values(p_actor,actor.username,subject,label,'tool_'||operation,
      case when previous.id is not null then jsonb_build_object('status',previous.status,'condition',previous.condition) end,
      case when operation='category' then jsonb_build_object('name',title)
        else jsonb_build_object('status',asset.status,'condition',asset.condition,'date',day_of_event,'version',asset.version) end);
  return subject;
end;
$$;
revoke all on function public.record_tool_event(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.record_tool_event(uuid,jsonb) to service_role;
commit;
