// Keep one-off purchases on the receipt without creating a supplier record.
const marker = '[One-time shop] '

export function receiptNotes(shop: string, notes: string) {
  return [shop ? marker + shop : '', notes.trim()].filter(Boolean).join('\n') || null
}

export function readReceiptShop(notes: string | null) {
  if (!notes?.startsWith(marker)) return { name: null, notes }
  const [name, ...rest] = notes.slice(marker.length).split('\n')
  return { name: name.trim() || null, notes: rest.join('\n') || null }
}
