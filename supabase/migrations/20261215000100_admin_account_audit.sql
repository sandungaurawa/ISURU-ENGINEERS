begin;

alter table public.app_users add column deleted_at timestamptz,
  add constraint deleted_users_stay_inactive check (deleted_at is null or status = 'inactive');

create table public.admin_account_audit (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default clock_timestamp(),
  actor_id uuid not null,
  actor_username text not null,
  target_id uuid not null,
  target_username text not null,
  action text not null check (action in ('reset_password', 'delete_account'))
);
alter table public.admin_account_audit enable row level security;
revoke all on public.admin_account_audit from public, anon, authenticated, service_role;
grant select on public.admin_account_audit to service_role;

create function public.admin_account_action(
  p_actor uuid, p_target uuid, p_action text, p_hash text
) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  actor_name text;
  target public.app_users%rowtype;
begin
  if p_actor = p_target then return 'self'; end if;
  -- Lock both rows in a stable order, including when two admins target each other.
  perform id from public.app_users where id in (p_actor, p_target) order by id for update;
  select username into actor_name from public.app_users
    where id = p_actor and role = 'admin' and status = 'approved'
      and deleted_at is null and must_change_password is not true;
  if not found then return 'forbidden'; end if;
  select * into target from public.app_users where id = p_target and deleted_at is null;
  if not found then return 'missing'; end if;

  if p_action = 'reset_password' and target.status in ('approved', 'inactive')
      and length(p_hash) = 60 then
    update public.app_users set password_hash = p_hash, must_change_password = true,
      updated_at = now() where id = p_target;
  elsif p_action = 'delete_account' then
    update public.app_users set status = 'inactive', deleted_at = now(),
      password_hash = 'disabled', updated_at = now() where id = p_target;
  else
    return 'invalid';
  end if;

  update public.app_sessions set revoked_at = now()
    where user_id = p_target and revoked_at is null;
  insert into public.admin_account_audit(actor_id, actor_username, target_id, target_username, action)
    values (p_actor, actor_name, p_target, target.username, p_action);
  return 'ok';
end;
$$;
revoke all on function public.admin_account_action(uuid,uuid,text,text) from public, anon, authenticated;
grant execute on function public.admin_account_action(uuid,uuid,text,text) to service_role;
commit;
