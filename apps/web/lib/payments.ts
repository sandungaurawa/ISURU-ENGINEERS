import { supabaseAdmin } from './supabase/admin'

// Keep existing registers readable until the bank account migration is installed.
export async function withBank<T extends { error: { code: string } | null }>(
  query: (fields: string) => PromiseLike<T>
) {
  const result = await query('bank:workshop_bank_accounts(bank_name,last_four),')
  return result.error?.code === 'PGRST200' ? await query('') : result
}

export function validPayment(body: Record<string, unknown>) {
  if (body.payment_method === 'CASH') return !body.bank_account_id
  return body.payment_method === 'BANK_TRANSFER' &&
    typeof body.bank_account_id === 'string' &&
    /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(body.bank_account_id)
}

const operations = {
  invoice: ['record_workshop_invoice_payment', 'p_invoice_id'],
  expense: ['record_workshop_expense_payment', 'p_expense_id'],
  advance: ['record_workshop_worker_advance', 'p_worker_id'],
  payroll: ['record_workshop_payroll_payment', 'p_payroll_line_id'],
} as const

export function recordPayment(kind: keyof typeof operations, body: Record<string, unknown>,
  args: Record<string, unknown>) {
  const [rpc, target] = operations[kind]
  if (body.payment_method === 'CASH') return supabaseAdmin.rpc(rpc, args)
  return supabaseAdmin.rpc('record_workshop_bank_transfer', {
    p_kind: kind, p_target_id: args[target], p_account_id: body.bank_account_id,
    p_amount: args.p_amount, p_date: args.p_payment_date ?? args.p_advance_date,
    p_reference: args.p_reference_number, p_notes: args.p_notes, p_user_id: args.p_user_id,
  })
}
