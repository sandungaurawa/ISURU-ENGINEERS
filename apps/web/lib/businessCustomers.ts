export const businessFields = [
  ['business_name', 'Business name', 150, 'ව්‍යාපාරයේ නම'],
  ['contact_person', 'Contact person', 150, 'සම්බන්ධ කරගත යුතු පුද්ගලයා'],
  ['contact_phone', 'Contact person phone', 50, 'සම්බන්ධතා දුරකථන අංකය'],
  ['business_registration_number', 'Business registration number', 100, 'ව්‍යාපාර ලියාපදිංචි අංකය'],
  ['billing_address', 'Billing address', 1000, 'බිල්පත් ලිපිනය'],
] as const

export type BusinessField = (typeof businessFields)[number][0]
export const businessColumns = businessFields.map(([key]) => key).join(',')

// Allow legacy reads during rollout. Never retry a write after a schema error.
export async function readWithBusiness<T extends { error: { code: string } | null }>(
  read: (extended: boolean) => PromiseLike<T>,
) {
  const result = await read(true)
  return result.error?.code === '42703' ? await read(false) : result
}
