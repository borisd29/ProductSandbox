import {scopeChecks} from './schema.ts'
import type { Requirements } from './requirements.ts'
import type { Batch, Template, Preferences, Origin, Values } from './schema.ts'

export const priorities = ['Critical','High', 'Medium', 'Low','Very Low','Unassigned'] as const
export const units = { points: 'Story points', days: 'Man-days', hours: 'Man-hours' } as const
export type Unit = keyof typeof units
export const hoursPerDay = 8
export type Item = {
  sampleId?: number
  spec?: Requirements
  id: number
  customKey?: string
  title: string
  priority: typeof priorities[number]
  points?: number
  hours?: number
  value?: number
  info?: Values
  origin?: Origin
  reviewLater?: string[]
}
export type Scenario = {
  sample?: 'demo' | 'empty'
  name: string
  scope: number[]
  unit: Unit
  pointCapacity: number
  hourCapacity: number
}
export type Workspace = { items: Item[]; scenarios: Scenario[]; active: number; nextId: number; prefix?: string
  batches?:Batch[]; templates?:Template[]; preferences?:Preferences; samplesTagged?:boolean }

// Scope membership uses stable internal IDs, independent of editable display keys.
export function itemKey(item: Pick<Item, 'id' | 'customKey'>, prefix = 'PS') {
  return item.customKey ?? prefix + '-' + item.id
}

export function uniqueKeys(items: Item[], prefix: string) {
  return new Set(items.map(item => itemKey(item, prefix).toUpperCase())).size === items.length
}

export function nextItemId(data: Workspace) {
  const keys = new Set(data.items.map(item => itemKey(item, data.prefix)))
  let id = data.nextId
  while (keys.has(itemKey({id}, data.prefix))) id++
  return id
}

export function valueShare(selected: number, total: number) {
  return total ? formatUsage(selected / total * 100) : '—'
}

export function backlogValue(items: Item[]) {
  return items.reduce((sum, item) => sum + (item.value??0), 0)
}

// Time estimates share a single source in hours. Add integer hundredths of an
// hour to keep fractional estimates exact at the overload boundary.
const precision = { points: 100, hours: 100, days: 100 * hoursPerDay }

export function timeInHours(amount: number, unit: 'hours' | 'days') {
  return Math.round(amount * precision[unit]) / precision.hours
}

export function capacityFor(scenario: Scenario, unit = scenario.unit) {
  if (unit === 'points') return scenario.pointCapacity
  return scenario.hourCapacity / (unit === 'days' ? hoursPerDay : 1)
}

export function withCapacity(scenario: Scenario, unit: Unit, amount: number): Scenario {
  return unit === 'points'
    ? { ...scenario, unit, pointCapacity: amount }
    : { ...scenario, unit, hourCapacity: timeInHours(amount, unit) }
}

export function estimate(item: Item, unit: Unit) {
  if (unit === 'points') return item.points
  if (item.hours === undefined) return undefined
  return unit === 'days' ? item.hours / hoursPerDay : item.hours
}

export function effortLabel(unit: Unit, amount: number) {
  const plural = units[unit].toLowerCase()
  return Math.abs(amount) === 1 ? plural.slice(0, -1) : plural
}

export function formatEffort(amount: number, unit: Unit) {
  return amount + ' ' + effortLabel(unit, amount)
}

export function inputLimits(unit: Unit, capacity = false) {
  const max = unit === 'points' ? (capacity ? 9999 : 999) : (capacity ? 99999 : 9999) / (unit === 'days' ? hoursPerDay : 1)
  const step = capacity && unit==='points' ? 1 : 1 / precision[unit]
  return { min: step, step, max }
}

export function scopedItems(items: Item[], scenario: Scenario) {
  const selected = new Set(scenario.scope)
  return items.filter(item => selected.has(item.id))
}

export function summarize(items: Item[], scenario: Scenario, checks=scopeChecks(items,scenario.scope)) {
  const included = scopedItems(items, scenario)
  const { unit } = scenario
  const scale = precision[unit]
  const capacity = capacityFor(scenario)
  const limit = Math.round(capacity * scale)
  const missing: Item[] = []
  let total = 0
  for (const item of included) {
    if(checks.excluded.has(item.id))continue
    const amount = estimate(item, unit)
    if (amount === undefined) missing.push(item)
    else total += Math.round(amount * scale)
  }
  const value = backlogValue(included)
  const remaining = (limit - total) / scale
  return { unit, capacity, effort: total / scale, value, count: included.length, remaining, missing,
    percent: limit>0?total / limit * 100:0, overloaded: remaining < 0 }
}

export type Summary = ReturnType<typeof summarize>

export function effortDifference(plan: Summary, active: Summary) {
  if (plan.unit !== active.unit || plan.missing.length || active.missing.length) return undefined
  const scale = precision[plan.unit]
  return Math.round((plan.effort - active.effort) * scale) / scale
}

export function formatUsage(percent: number) {
  const rounded = Number(percent.toFixed(1))
  // Keep the label consistent with the capacity warning, even for large teams.
  if ((rounded === 100 || rounded === 0) && rounded !== percent) {
    if (percent < 0.005) return '<0.01%'
    if (percent > 100 && percent < 100.005) return '>100%'
    if (percent < 100 && percent > 99.995) return '<100%'
    return percent.toFixed(2) + '%'
  }
  return rounded + '%'
}

export function valuePoints(amount: number) {
  return amount + (Math.abs(amount) === 1 ? ' point' : ' points')
}

export function balance(remaining: number, unit: Unit = 'points') {
  if (!remaining) return 'At capacity'
  return formatEffort(Math.abs(remaining), unit) + (remaining > 0 ? ' available' : ' over capacity')
}

export function capacityStatus(stats: Summary) {
  if (!stats.missing.length) return balance(stats.remaining, stats.unit)
  return stats.overloaded ? 'At least ' + balance(stats.remaining, stats.unit) : 'Estimates needed'
}

export function removeItem(data: Workspace, id: number): Workspace {
  return { ...data, items: data.items.filter(item => item.id !== id),
    scenarios: data.scenarios.map(s => ({ ...s, scope: s.scope.filter(key => key !== id) })) }
}

const items: Item[] = [
  { id: 101, title: 'Single sign-on for enterprise teams', priority: 'High', points: 8, hours: 32, value: 95 },
  { id: 102, title: 'Role-based access controls', priority: 'High', points: 5, hours: 24, value: 90 },
  { id: 103, title: 'Export reports to CSV', priority: 'Medium', points: 3, hours: 12, value: 65 },
  { id: 104, title: 'Custom dashboard widgets', priority: 'Medium', points: 8, hours: 36, value: 75 },
  { id: 105, title: 'Audit log for admin actions', priority: 'High', points: 5, hours: 20, value: 85 },
  { id: 106, title: 'Email notification preferences', priority: 'Low', points: 3, hours: 8, value: 40 },
  { id: 107, title: 'Bulk user invitations', priority: 'Medium', points: 5, hours: 16, value: 70 },
  { id: 108, title: 'Saved filters for reports', priority: 'Low', points: 3, hours: 10, value: 45 },
  { id: 109, title: 'Automated invoice reconciliation', priority: 'High', points: 13, hours: 56, value: 95 },
  { id: 110, title: 'Scheduled report delivery', priority: 'Medium', points: 8, hours: 28, value: 80 },
  { id: 111, title: 'Workspace branding options', priority: 'Low', points: 5, hours: 12, value: 35 },
  { id: 112, title: 'Usage alerts for team leads', priority: 'Medium', points: 3, hours: 10, value: 60 },
]
export const demo: Workspace = {
  items, active: 0, nextId: 113,
  scenarios: [
    { name: 'Balanced release', unit: 'points', pointCapacity: 40, hourCapacity: 160, scope: [101,102,103,105,107,108,112] },
    { name: 'Enterprise essentials', unit: 'points', pointCapacity: 40, hourCapacity: 160, scope: [101,102,105,107,109] },
    { name: 'Stretch release', unit: 'points', pointCapacity: 40, hourCapacity: 160, scope: [101,102,103,104,105,107,109] },
  ]
}

// Upgrade the original points-only workspace without assigning time estimates
// to user-created tasks or guessing a points-to-hours conversion.
type LegacyPlan = Pick<Scenario, 'name' | 'scope'> & { capacity: number }
export function restoreWorkspace(data: Omit<Workspace, 'scenarios'> & { scenarios: (Scenario | LegacyPlan)[] }) {
  const legacy = data.scenarios.every(s => !('unit' in s) && 'capacity' in s)
  const workspace: Workspace = {
    ...data,
    scenarios: data.scenarios.map(s => 'unit' in s ? s : {
      name: s.name, scope: s.scope, unit: 'points', pointCapacity: s.capacity, hourCapacity: 160,
    }),
    items: legacy ? data.items.map(item => {
      const sample = items.find(i => i.id === item.id && i.title === item.title && i.points === item.points)
      return sample ? { ...item, hours: sample.hours } : item
    }) : data.items,
  }
  return validWorkspace(workspace) ? workspace : undefined
}

export function validWorkspace(data: Workspace) {
  const positive = (n: number) => Number.isSafeInteger(n) && n > 0
  const validHours = (n: number, max: number) =>
    Number.isFinite(n) && n > 0 && n <= max && timeInHours(n, 'hours') === n
  if (!Array.isArray(data.items) || !Array.isArray(data.scenarios)) return false
  const ids = new Set(data.items.map(item => item.id))
  return ids.size === data.items.length &&
    (data.prefix === undefined || /^[A-Z][A-Z0-9]{0,9}$/.test(data.prefix)) &&
    Number.isInteger(data.active) && !!data.scenarios[data.active] && positive(data.nextId) &&
    data.items.every(i => positive(i.id) && typeof i.title === 'string' && !!i.title.trim() && priorities.includes(i.priority)
      && (i.customKey === undefined || /^[A-Z0-9][A-Z0-9_-]{0,23}$/.test(i.customKey))
      && (i.points !== undefined || i.hours !== undefined || !!i.info)
      && (i.points === undefined || (Number.isFinite(i.points) && i.points>=0 && i.points <= 999))
      && (i.hours === undefined || i.hours===0 || validHours(i.hours, 9999))
      && (i.value===undefined || (positive(i.value) && i.value <= 100))) &&
    data.items.every(i=>i.id<data.nextId) &&
    uniqueKeys(data.items, data.prefix ?? 'PS') &&
    data.scenarios.every(s => typeof s.name === 'string' && Object.hasOwn(units, s.unit)
      && positive(s.pointCapacity) && s.pointCapacity <= 9999 && validHours(s.hourCapacity, 99999)
      && Array.isArray(s.scope) && s.scope.every(id => ids.has(id)) && new Set(s.scope).size === s.scope.length)
}
