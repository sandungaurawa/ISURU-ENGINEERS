begin;
create table public.staff_worker_links (
  user_id uuid primary key references public.app_users on delete cascade,
  worker_id uuid not null unique references public.workshop_workers on delete cascade,
  linked_by uuid not null,
  linked_at timestamptz not null default now()
);
create table public.workshop_requests (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null,
  author_name text not null,
  kind text not null,
  detail text not null check(char_length(detail) between 1 and 600),
  created_at timestamptz not null default now(),
  decision text check(decision in ('DONE','DECLINED')),
  reviewed_by uuid,
  reviewed_at timestamptz
);
alter table public.staff_worker_links enable row level security;
alter table public.workshop_requests enable row level security;
revoke all on public.staff_worker_links,public.workshop_requests from public,anon,authenticated;
grant select,insert,delete on public.staff_worker_links to service_role;
grant select,insert,update(decision,reviewed_by,reviewed_at) on public.workshop_requests to service_role;

create function public.reset_workshop_access() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.role is distinct from old.role or new.status is distinct from old.status then
    update public.app_sessions set revoked_at=now() where user_id=new.id and revoked_at is null;
    delete from public.staff_worker_links where user_id=new.id;
  end if;
  return new;
end $$;
revoke all on function public.reset_workshop_access() from public,anon,authenticated;
create trigger reset_workshop_access after update of role,status on public.app_users
  for each row execute function public.reset_workshop_access();

alter table public.admin_account_audit drop constraint workshop_audit_action_check,
  add constraint workshop_audit_action_check check (action in (
    'reset_password','delete_account','login','change_password','material_created','material_updated',
    'material_deactivated','material_reactivated','material_deleted','stock_adjustment','stock_movement','job_created',
    'tool_category','tool_register','tool_issue','tool_return','tool_status','tool_edit','worker_link','worker_unlink','workshop_request','request_review'
  ));

create function public.audit_workshop_access() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  actor uuid;
  subject uuid;
  event_name text;
  label text;
begin
  if tg_table_name='staff_worker_links' then
    if tg_op='INSERT' then
      actor:=new.linked_by; subject:=new.user_id; event_name:='worker_link'; label:=new.worker_id::text;
      if not exists(select from public.app_users where id=subject and role='staff' and status='approved' for update)
        or not exists(select from public.workshop_workers where id=new.worker_id and is_active for update)
      then raise exception 'Inactive profile'; end if;
    else
      actor:=(nullif(current_setting('request.headers',true),'')::jsonb->>'x-workshop-actor')::uuid;
      subject:=old.user_id; event_name:='worker_unlink'; label:=old.worker_id::text;
    end if;
  else
    actor:=coalesce(new.reviewed_by,new.author_id); subject:=new.id;
    event_name:=case when tg_op='INSERT' then 'workshop_request' else 'request_review' end;
    label:=concat_ws(' · ',new.kind,new.decision);
  end if;
  insert into public.admin_account_audit(actor_id,actor_username,target_id,target_label,action)
    values(actor,coalesce((select username from public.app_users where id=actor),'system'),subject,label,event_name);
  return null;
end $$;
revoke all on function public.audit_workshop_access() from public,anon,authenticated;
create trigger audit_staff_link after insert or delete on public.staff_worker_links
  for each row execute function public.audit_workshop_access();
create trigger audit_workshop_request after insert or update on public.workshop_requests
  for each row execute function public.audit_workshop_access();

-- Access to workshop data is mediated by the server's application sessions.
do $$
declare r record;
begin
  for r in select tablename from pg_tables where schemaname='public' and tablename in
    ('app_users','app_sessions','jobs','customers','quotations','quotation_items','quotation_estimates',
    'quotation_sketches','invoices','invoice_items','invoice_payments','customer_advances','bank_accounts',
    'workshop_workers','worker_advances','worker_attendance','payroll_lines','payroll_runs','payroll_payments',
    'expenses','expense_payments','suppliers','tools','tool_transactions','products','inventory_items',
    'inventory_transactions','inventory_transaction_items','inventory_balances','material_scrap','material_scrap_sales')
  loop
    execute format('revoke all on public.%I from public,anon,authenticated',r.tablename);
  end loop;
end $$;
commit;
