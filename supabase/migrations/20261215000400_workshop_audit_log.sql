begin;

-- Keep the original ids, actor names and timestamps of all admin actions.
alter table public.admin_account_audit
  drop constraint admin_account_audit_action_check,
  alter column actor_id drop not null,
  alter column target_username drop not null,
  add column target_label text,
  add column old_values jsonb,
  add column new_values jsonb,
  add constraint workshop_audit_action_check check (action in (
    'reset_password','delete_account','login','change_password',
    'material_created','material_updated','material_deactivated','material_reactivated',
    'material_deleted','stock_adjustment','stock_movement','job_created'
  ));
create index workshop_audit_action_idx on public.admin_account_audit(action,id desc);
alter table public.admin_account_audit enable row level security;
revoke all on public.admin_account_audit from public,anon,authenticated,service_role;
grant select on public.admin_account_audit to service_role;

-- A trigger writes in the business transaction. Only allow-listed business fields
-- enter the log. Session tokens, password hashes and request headers are never copied.
create function public.audit_workshop_event() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid;
  actor_name text;
  subject uuid;
  label text;
  event_name text;
  before_data jsonb;
  after_data jsonb;
  field_names text[] := array[
    'sku','name','description','category','category_id','subcategory_id',
    'standard_material_size_id','tracking_method','unit','thickness_mm','width',
    'height','diameter','length','length_unit','dimension_unit','cost_price',
    'selling_price','reorder_level','is_active'
  ];
begin
  case tg_table_name
    when 'app_sessions' then
      actor := new.user_id;
      subject := actor;
      event_name := 'login';
    when 'app_users' then
      actor := new.id;
      subject := actor;
      event_name := 'change_password';
    when 'products' then
      -- The web server supplies the signed-in actor on its own service-role request.
      -- Never trust headers from browser roles, or guess the last editor on DELETE.
      if current_setting('role', true) = 'service_role' then
        actor := (nullif(current_setting('request.headers',true),'')::jsonb ->> 'x-workshop-actor')::uuid;
      end if;
      if tg_op <> 'INSERT' then
        select jsonb_object_agg(key,value) into before_data
          from jsonb_each(to_jsonb(old)) where key = any(field_names);
      end if;
      if tg_op <> 'DELETE' then
        select jsonb_object_agg(key,value) into after_data
          from jsonb_each(to_jsonb(new)) where key = any(field_names);
      end if;
      if tg_op = 'DELETE' then
        subject := old.id;
        label := concat_ws(' · ',old.sku,old.name);
        event_name := 'material_deleted';
      else
        subject := new.id;
        label := concat_ws(' · ',new.sku,new.name);
        if tg_op = 'INSERT' then
          event_name := 'material_created';
        else
          if before_data = after_data then return null; end if;
          event_name := case
            when old.is_active and not new.is_active then 'material_deactivated'
            when not old.is_active and new.is_active then 'material_reactivated'
            else 'material_updated' end;
          select jsonb_object_agg(key,value),jsonb_object_agg(key,after_data->key)
            into before_data, after_data
            from jsonb_each(before_data)
            where value is distinct from after_data->key;
        end if;
      end if;
    when 'jobs' then
      actor := new.created_by;
      subject := new.id;
      label := concat_ws(' · ',new.job_code,new.title);
      event_name := 'job_created';
      after_data := jsonb_build_object('status',new.status,'estimated_amount',new.estimated_amount,
        'customer_id',new.customer_id,'job_type_id',new.job_type_id);
    when 'inventory_transactions' then
      if tg_op='UPDATE' then
        if old.status is not distinct from new.status then return null; end if;
        before_data := jsonb_build_object('status',old.status);
      end if;
      actor := new.created_by;
      subject := new.id;
      label := new.transaction_code;
      event_name := 'stock_adjustment';
      after_data := jsonb_build_object('status',new.status,'reference_number',new.reference_number,'notes',new.notes);
    when 'stock_movements' then
      actor := new.created_by;
      subject := new.product_id;
      select concat_ws(' · ',sku,name) into label from public.products where id=subject;
      event_name := 'stock_movement';
      before_data := jsonb_build_object('quantity',new.previous_quantity);
      after_data := jsonb_build_object('quantity',new.new_quantity,'movement_type',new.movement_type,
        'movement_quantity',new.quantity,'notes',new.notes);
    else raise exception 'Unexpected audit source';
  end case;

  select username into actor_name from public.app_users where id=actor;
  insert into public.admin_account_audit(actor_id,actor_username,target_id,target_username,
    action,target_label,old_values,new_values)
  values(actor,coalesce(actor_name,'System'),subject,
    case when event_name in ('login','change_password') then actor_name end,
    event_name,label,before_data,after_data);
  return null;
end;
$$;
revoke all on function public.audit_workshop_event() from public,anon,authenticated,service_role;

create trigger audit_user_login after insert on public.app_sessions
  for each row execute function public.audit_workshop_event();
-- The existing admin_account_action RPC already audits forced resets and deletions.
create trigger audit_user_password after update of password_hash on public.app_users
  for each row when (old.password_hash is distinct from new.password_hash
    and new.deleted_at is null and new.must_change_password is not true)
  execute function public.audit_workshop_event();
create trigger audit_material_change after insert or update or delete on public.products
  for each row execute function public.audit_workshop_event();
create trigger audit_job_creation after insert on public.jobs
  for each row execute function public.audit_workshop_event();
create trigger audit_stock_adjustment after insert or update of status on public.inventory_transactions
  for each row when (new.transaction_type='ADJUSTMENT')
  execute function public.audit_workshop_event();
create trigger audit_stock_movement after insert on public.stock_movements
  for each row execute function public.audit_workshop_event();
commit;
