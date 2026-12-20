begin;

create table public.job_team_members (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs(id) on delete cascade,
  worker_id uuid references public.workshop_workers(id),
  user_id uuid references public.app_users(id),
  duty text not null check (duty in ('fabrication','design','management','installation','support')),
  assigned_by uuid not null references public.app_users(id),
  assigned_at timestamptz not null default now(),
  check (num_nonnulls(worker_id, user_id) = 1),
  unique (job_id, worker_id),
  unique (job_id, user_id)
);

alter table public.job_team_members enable row level security;
revoke all on public.job_team_members from public, anon, authenticated;
grant select, insert, delete on public.job_team_members to service_role;

commit;
