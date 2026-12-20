export const packages: Record<string, string[]> = {
  Piece: ['Packet', 'Box'],
  Kg: ['Packet', 'Bag'],
  Litre: ['Tin', 'Bottle'],
}

export function purchaseSettings(data: Record<string, unknown>) {
  const { unit, purchase_unit, units_per_purchase: factor, purchase_price: price } = data
  if (typeof unit !== 'string' || typeof purchase_unit !== 'string' ||
      data.tracking_method !== 'BULK' || !Object.hasOwn(packages, unit) ||
      !packages[unit].includes(purchase_unit) ||
      typeof factor !== 'number' || !Number.isFinite(factor) || factor <= 0 ||
      factor > 10000000 || Number(factor.toFixed(3)) !== factor ||
      (unit === 'Piece' && !Number.isInteger(factor)) ||
      typeof price !== 'number' || !Number.isFinite(price) || price < 0 || price > 1e12) return null
  return { purchase_unit, units_per_purchase: factor, purchase_price: price,
    cost_price: Number((price / factor).toFixed(8)) }
}
