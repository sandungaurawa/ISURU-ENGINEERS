begin;
create table public.workshop_preferences (
  id integer primary key default 1 check (id = 1),
  revision integer not null default 1,
  staff_requests boolean not null default true,
  job_progress boolean not null default true,
  materials boolean not null default true,
  scrap boolean not null default true,
  tools boolean not null default true,
  damage boolean not null default true,
  admin_alerts boolean not null default true,
  manager_alerts boolean not null default true,
  updated_by uuid,
  updated_at timestamptz not null default now()
);
insert into public.workshop_preferences default values;
alter table public.workshop_preferences enable row level security;
revoke all on public.workshop_preferences from public,anon,authenticated,service_role;
grant select,update on public.workshop_preferences to service_role;

alter table public.admin_account_audit drop constraint workshop_audit_action_check,
  add constraint workshop_audit_action_check check (action in (
    'reset_password','delete_account','login','change_password','material_created','material_updated',
    'material_deactivated','material_reactivated','material_deleted','stock_adjustment','stock_movement','job_created',
    'tool_category','tool_register','tool_issue','tool_return','tool_status','tool_edit','worker_link','worker_unlink',
    'workshop_request','request_review','workshop_preferences'
  ));

create function public.audit_workshop_preferences() returns trigger
language plpgsql security definer set search_path = '' as $$
declare actor text;
begin
  select username into actor from public.app_users where id=new.updated_by and role='admin' and status='approved';
  if not found then raise exception 'Admin required'; end if;
  new.revision := old.revision + 1;
  new.updated_at := clock_timestamp();
  insert into public.admin_account_audit(actor_id,actor_username,target_id,target_label,action,old_values,new_values)
  values(new.updated_by,actor,new.updated_by,'Workshop preferences','workshop_preferences',
    to_jsonb(old)-'updated_by'-'updated_at'-'id'-'revision',to_jsonb(new)-'updated_by'-'updated_at'-'id'-'revision');
  return new;
end $$;
revoke all on function public.audit_workshop_preferences() from public,anon,authenticated;
create trigger audit_workshop_preferences before update on public.workshop_preferences
  for each row execute function public.audit_workshop_preferences();
commit;
