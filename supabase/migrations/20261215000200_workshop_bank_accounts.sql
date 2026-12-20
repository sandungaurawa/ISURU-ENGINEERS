begin;

create table public.workshop_bank_accounts (
  id uuid primary key default gen_random_uuid(),
  bank_name text not null check (length(btrim(bank_name)) between 1 and 100),
  branch text not null check (length(btrim(branch)) between 1 and 100),
  account_holder text not null check (length(btrim(account_holder)) between 1 and 150),
  account_number text not null check (account_number ~ '^[0-9]{4,34}$'),
  last_four text generated always as (right(account_number, 4)) stored,
  is_active boolean not null default true,
  created_by uuid references public.app_users(id),
  created_at timestamptz not null default now()
);
create unique index workshop_bank_unique on public.workshop_bank_accounts
  (lower(btrim(bank_name)), account_number);
alter table public.workshop_bank_accounts enable row level security;
revoke all on public.workshop_bank_accounts from public, anon, authenticated, service_role;
grant select, insert, update(is_active) on public.workshop_bank_accounts to service_role;

-- Existing payments keep their original methods and no assigned account.
alter table public.invoice_payments add column bank_account_id uuid references public.workshop_bank_accounts(id);
alter table public.expense_payments add column bank_account_id uuid references public.workshop_bank_accounts(id);
alter table public.worker_advances add column bank_account_id uuid references public.workshop_bank_accounts(id);
alter table public.payroll_payments add column bank_account_id uuid references public.workshop_bank_accounts(id);

-- Apply the new rules to inserts only. The transfer RPC sets the account for this transaction.
create function public.check_workshop_payment_method() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.payment_method = 'BANK_TRANSFER' then
    new.bank_account_id := nullif(current_setting('workshop.bank_account_id', true), '')::uuid;
    perform 1 from public.workshop_bank_accounts
      where id = new.bank_account_id and is_active for share;
    if not found then raise exception 'Select an active bank account.'; end if;
  elsif new.payment_method <> 'CASH' or new.bank_account_id is not null then
    raise exception 'Select Cash or Bank Transfer.';
  end if;
  return new;
end;
$$;
revoke all on function public.check_workshop_payment_method() from public, anon, authenticated;

create trigger invoice_payment_method before insert on public.invoice_payments
  for each row execute function public.check_workshop_payment_method();
create trigger expense_payment_method before insert on public.expense_payments
  for each row execute function public.check_workshop_payment_method();
create trigger worker_advance_method before insert on public.worker_advances
  for each row execute function public.check_workshop_payment_method();
create trigger payroll_payment_method before insert on public.payroll_payments
  for each row execute function public.check_workshop_payment_method();

create function public.record_workshop_bank_transfer(
  p_kind text, p_target_id uuid, p_account_id uuid, p_amount numeric, p_date date,
  p_reference text, p_notes text, p_user_id uuid
) returns uuid language plpgsql security invoker set search_path = '' as $$
begin
  perform set_config('workshop.bank_account_id', p_account_id::text, true);
  case p_kind
    when 'invoice' then return public.record_workshop_invoice_payment(
      p_target_id,p_amount,p_date,'BANK_TRANSFER',p_reference,p_notes,p_user_id);
    when 'expense' then return public.record_workshop_expense_payment(
      p_target_id,p_amount,p_date,'BANK_TRANSFER',p_reference,p_notes,p_user_id);
    when 'advance' then return public.record_workshop_worker_advance(
      p_target_id,p_amount,p_date,'BANK_TRANSFER',p_reference,p_notes,p_user_id);
    when 'payroll' then return public.record_workshop_payroll_payment(
      p_target_id,p_amount,p_date,'BANK_TRANSFER',p_reference,p_notes,p_user_id);
    else raise exception 'Invalid payment type.';
  end case;
end;
$$;
revoke all on function public.record_workshop_bank_transfer(text,uuid,uuid,numeric,date,text,text,uuid)
  from public, anon, authenticated;
grant execute on function public.record_workshop_bank_transfer(text,uuid,uuid,numeric,date,text,text,uuid)
  to service_role;
commit;
