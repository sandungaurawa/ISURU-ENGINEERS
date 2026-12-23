begin;
create table if not exists public.job_drawings (
 job_id uuid references public.jobs(id) on delete cascade,
 revision integer check (revision > 0),
 image text not null check (length(image)<=2000000 and image like 'data:image/jpeg;base64,/9j/%'),
 measurements text not null check(length(measurements)<=500),
 specifications text not null check(length(specifications)<=1500),
 instructions text not null check(length(instructions)<=1500),
 created_at timestamptz not null default now(),
 created_by uuid references public.app_users(id) on delete set null,
 approved_at timestamptz,
 approved_by uuid references public.app_users(id) on delete set null,
 primary key(job_id,revision)
);
alter table public.job_drawings enable row level security;
revoke all on public.job_drawings from public, anon, authenticated, service_role;
grant select,insert,update(approved_at,approved_by) on public.job_drawings to service_role;
commit;
