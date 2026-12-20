const units: Record<string, number> = {
  ft: 304.8, foot: 304.8, feet: 304.8, inch: 25.4, inches: 25.4, in: 25.4,
  mm: 1, millimeter: 1, millimeters: 1, cm: 10, centimeter: 10, centimeters: 10,
  m: 1000, meter: 1000, meters: 1000, metre: 1000, metres: 1000,
}

export function scale(unit: string) {
  return units[unit.trim().toLowerCase()]
}

export function convertLength(value: number, from: string, to: string) {
  return Number((value * scale(from) / scale(to)).toFixed(10))
}

// Inch cuts on a legacy feet-based piece can be recurring decimals.
// Assign conversion rounding to the last cut to avoid a phantom offcut.
export function cutPlan(raw: string[], source: number) {
  const lengths = raw.map(value => Number(value) > 0 ? Number(value) : 0)
  const sum = lengths.reduce((n,x) => n + Math.round(x * 1e10), 0)
  const delta = Math.round(source * 1e10) - sum
  const last = lengths.length - 1
  if (Math.abs(delta) <= lengths.length && lengths[last] > 0) {
    lengths[last] = (Math.round(lengths[last] * 1e10) + delta) / 1e10
    return { lengths, total: source }
  }
  return { lengths, total: sum / 1e10 }
}

export function splitLength(value: number, unit: string) {
  const inches = Number(convertLength(value, unit, 'inch').toFixed(4))
  const feet = Math.floor(inches / 12)
  return { feet, inches: Number((inches - feet * 12).toFixed(4)) }
}

export function formatLength(value: number, unit?: string | null) {
  if (!unit || !scale(unit)) return [value,unit].filter(x=>x!=null).join(' ')
  const { feet, inches } = splitLength(value, unit)
  const approx = Math.abs(convertLength(feet * 12 + inches, 'inch', unit) - value) > 1e-8
  const label = feet + ' ft ' + inches + ' in'
  return approx ? '≈ ' + label + ' (' + value + ' ' + unit + ')' : label
}
