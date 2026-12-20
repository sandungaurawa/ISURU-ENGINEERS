export function canAccessExpenses(role?: string | null) {
  return role === 'admin' || role === 'manager'
}
