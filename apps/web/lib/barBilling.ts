// Customer billing units only. Stock and cutting retain their measured lengths.
export function isBarUnit(unit: string) {
  return /^(?:full +)?bars?$/i.test(unit.trim())
}
