begin;

create table public.customer_advances (
  id uuid primary key default gen_random_uuid(),
  receipt_no bigint generated always as identity unique,
  request_id uuid not null unique,
  job_id uuid not null references public.jobs(id),
  customer_id uuid not null references public.customers(id),
  amount numeric(14,2) not null check(amount > 0),
  applied numeric(14,2) not null default 0 check(applied between 0 and amount),
  payment_date date not null,
  payment_method text not null check(payment_method in ('CASH','BANK_TRANSFER')),
  bank_account_id uuid references public.workshop_bank_accounts(id),
  reference_number text check(length(reference_number) <= 100),
  notes text check(length(notes) <= 1000),
  recorded_by uuid not null references public.app_users(id),
  created_at timestamptz not null default now(),
  check ((payment_method = 'BANK_TRANSFER') = (bank_account_id is not null))
);
create index customer_advances_job on public.customer_advances(job_id,payment_date,receipt_no);
create index customer_advances_date on public.customer_advances(payment_date);
alter table public.customer_advances enable row level security;
revoke all on public.customer_advances from public, anon, authenticated, service_role;
grant select on public.customer_advances to service_role;

create function public.record_customer_advance(
  p_request uuid, p_job uuid, p_customer uuid, p_amount numeric, p_date date,
  p_method text, p_bank uuid, p_reference text, p_notes text, p_actor uuid
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  j public.jobs%rowtype;
  existing public.customer_advances%rowtype;
  result uuid;
begin
  select * into j from public.jobs where id=p_job for update;
  if not found or j.customer_id is distinct from p_customer or j.status='CANCELLED' then
    raise exception 'Select an available job for this customer.';
  end if;
  select * into existing from public.customer_advances where request_id=p_request;
  if found then
    if (existing.job_id,existing.amount,existing.payment_date,existing.payment_method,existing.bank_account_id,existing.recorded_by,existing.reference_number,existing.notes)
       is distinct from (p_job,p_amount,p_date,p_method,p_bank,p_actor,p_reference,p_notes)
    then raise exception 'Check the saved receipt before retrying.'; end if;
    return existing.id;
  end if;
  if p_amount is null or p_amount <= 0 or p_amount <> round(p_amount,2)
    or p_date is null or p_date > (now() at time zone 'Asia/Colombo')::date then
    raise exception 'Invalid advance amount or date.';
  end if;
  if exists(select 1 from public.invoices where job_id=p_job and status in ('ISSUED','PARTIAL','PAID')) then
    raise exception 'Invoice already issued. Use Record payment.';
  end if;
  if j.estimated_amount > 0 and p_amount + (select coalesce(sum(amount),0)
     from public.customer_advances where job_id=p_job) > j.estimated_amount then
    raise exception 'Advances cannot exceed the job estimate.';
  end if;
  if p_method='BANK_TRANSFER' then
    perform 1 from public.workshop_bank_accounts where id=p_bank and is_active for share;
    if not found then raise exception 'Select an active bank account.'; end if;
  end if;
  insert into public.customer_advances(request_id,job_id,customer_id,amount,payment_date,
    payment_method,bank_account_id,reference_number,notes,recorded_by)
  values(p_request,p_job,p_customer,p_amount,p_date,p_method,p_bank,p_reference,p_notes,p_actor)
  returning id into result;
  return result;
end;
$$;

-- Issue once, using available customer credit oldest first. Applying a receipt is
-- not a second cash collection, so it never inserts another invoice payment.
create or replace function public.issue_workshop_invoice(p_invoice_id uuid,p_user_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  inv public.invoices%rowtype;
  a public.customer_advances%rowtype;
  used numeric := 0;
  portion numeric;
  receipts jsonb := '[]';
begin
  select * into inv from public.invoices where id=p_invoice_id for update;
  if not found then raise exception 'Invoice not found'; end if;
  if inv.status <> 'DRAFT' then raise exception 'Only draft invoices can be issued'; end if;
  if inv.total_amount <= 0 then raise exception 'Invoice total must be greater than zero'; end if;
  perform 1 from public.jobs where id=inv.job_id and customer_id=inv.customer_id
    and status <> 'CANCELLED' for update;
  if not found then raise exception 'Select an available job for this customer.'; end if;
  for a in select * from public.customer_advances
    where job_id=inv.job_id and customer_id=inv.customer_id and applied < amount
    order by payment_date,receipt_no for update
  loop
    portion := least(a.amount-a.applied,inv.total_amount-used);
    update public.customer_advances set applied=applied+portion where id=a.id;
    receipts := receipts || jsonb_build_object('receipt_no',a.receipt_no,'amount',portion);
    used := used+portion;
    exit when used=inv.total_amount;
  end loop;
  update public.invoices set paid_amount=used, updated_at=now(),
    status=case when used=0 then 'ISSUED' when used=inv.total_amount then 'PAID' else 'PARTIAL' end
    where id=p_invoice_id;
  insert into public.invoice_events(invoice_id,event_type,actor_id,details)
    values(p_invoice_id,'ISSUED',p_user_id,jsonb_build_object('advance_paid',used,'receipts',receipts));
  return true;
end;
$$;

create function public.protect_job_credit() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (new.customer_id is distinct from old.customer_id or new.status='CANCELLED')
    and exists(select 1 from public.customer_advances where job_id=old.id and amount>applied)
  then raise exception 'This job has unapplied customer advances.'; end if;
  return new;
end;
$$;
create trigger protect_job_credit before update of customer_id,status on public.jobs
for each row execute function public.protect_job_credit();

create function public.customer_advance_total(p_from date,p_to date)
returns numeric language sql stable security invoker set search_path = '' as $$
  select coalesce(sum(amount),0) from public.customer_advances where payment_date between p_from and p_to;
$$;
revoke all on function public.protect_job_credit() from public,anon,authenticated;
revoke all on function public.record_customer_advance(uuid,uuid,uuid,numeric,date,text,uuid,text,text,uuid) from public,anon,authenticated;
grant execute on function public.record_customer_advance(uuid,uuid,uuid,numeric,date,text,uuid,text,text,uuid) to service_role;
revoke all on function public.customer_advance_total(date,date) from public,anon,authenticated;
grant execute on function public.customer_advance_total(date,date) to service_role;
commit;
