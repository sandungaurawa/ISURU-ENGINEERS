export function customerPrefix(type: string, name: string, business: string | null | undefined) {
  const company = type === 'business'
  const text = (company && business?.trim()) || name.trim()
  if (!text) return ''
  const words =
    text
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .match(/[A-Z0-9]+/g) ?? []
  const short =
    words
      .slice(0, 2)
      .map((word) => word.slice(0, 3))
      .join('') || (company ? 'COMPANY' : 'PERSON')
  return [company ? 'BIZ' : 'IND', short].join('-')
}

export function nextCustomerCode(
  prefix: string,
  rows: ReadonlyArray<{ customer_code: string | null }>,
) {
  if (!prefix) return ''
  let max = BigInt(0)
  const start = prefix + '-'
  for (const row of rows) {
    const code = row.customer_code?.toUpperCase()
    if (!code?.startsWith(start)) continue
    const digits = code.slice(start.length)
    if (!/^\d+$/.test(digits)) continue
    const n = BigInt(digits)
    if (n > max) max = n
  }
  return start + String(max + BigInt(1)).padStart(2, '0')
}
