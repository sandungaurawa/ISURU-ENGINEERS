export const toolPages = [
  ['tools', 'Tool dashboard', 'උපකරණ සාරාංශය'],
  ['tools-list', 'All tools', 'සියලු උපකරණ'],
  ['tools-categories', 'Tool categories', 'උපකරණ වර්ග'],
  ['tools-register', 'Register tool', 'උපකරණයක් ලියාපදිංචි කරන්න'],
  ['tools-issue', 'Issue tool', 'උපකරණ නිකුත් කිරීම'],
  ['tools-return', 'Return tool', 'උපකරණ ආපසු ගැනීම'],
  ['tools-history', 'Tool history', 'උපකරණ ඉතිහාසය'],
  ['tools-reports', 'Tool reports', 'උපකරණ වාර්තා'],
] as const

export const canUseTools = (role?: string) => role === 'admin' || role === 'manager'
export const toolStates = [
  'AVAILABLE',
  'ISSUED',
  'AT_WORKSITE',
  'UNDER_MAINTENANCE',
  'DAMAGED',
  'LOST',
  'RETIRED',
] as const
export type ToolState = (typeof toolStates)[number]
export type Tool = {
  id: string
  code: string
  legacy_code?: string | null
  name: string
  category_id: string
  version: number
  status: ToolState
  condition: string
  location: string | null
  description: string | null
  brand: string | null
  model: string | null
  serial_number: string | null
  purchase_date: string | null
  next_service?: string | null
  purchase_price: number | null
}
export type Movement = {
  id: number
  tool_id: string
  version: number
  event_date: string
  actor_name: string
  action: 'register' | 'issue' | 'return' | 'status' | 'edit'
  next_service?: string | null
  repair_cost?: number | null
  has_damage_photo?: boolean
  status: ToolState
  prior_status: ToolState | null
  holder: string | null
  expected_return: string | null
  condition: string
  prior_condition: string | null
  notes: string | null
}
export type ToolData = {
  service?: boolean
  categories: { id: string; name: string; sample_image?: string | null; description?: string | null }[]
  tools: Tool[]
  history: Movement[]
}
export const workshopDate = () =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Colombo' }).format(new Date())
export const checkedOut = (tool: Tool) => ['ISSUED', 'AT_WORKSITE'].includes(tool.status)
