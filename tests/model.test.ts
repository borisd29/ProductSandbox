import test from 'node:test'
import assert from 'node:assert/strict'
import { backlogValue, valueShare, itemKey, nextItemId, uniqueKeys } from '../src/model.ts'
import { balance, capacityFor, capacityStatus, effortDifference, estimate, restoreWorkspace, withCapacity, demo, formatUsage, summarize, removeItem, validWorkspace } from '../src/model.ts'

const [balanced, essentials, stretch] = demo.scenarios
test('value share uses the whole backlog and handles empty and full selection', () => {
  const total = backlogValue(demo.items)
  assert.equal(total, 835)
  assert.equal(valueShare(summarize(demo.items, balanced).value, total), '61.1%')
  assert.equal(valueShare(590, total), '70.7%')
  assert.equal(valueShare(0, total), '0%')
  assert.equal(valueShare(total, total), '100%')
  assert.equal(valueShare(0, 0), '—')
})

test('custom keys survive prefix changes, preserve scope and reserve future IDs', () => {
  const items = demo.items.map(i => i.id === 101 ? {...i, customKey: 'CRM-113'} : i)
  assert.equal(itemKey(items[0], 'APP'), 'CRM-113')
  assert.equal(itemKey(items[1], 'APP'), 'APP-102')
  assert.equal(nextItemId({...demo, items, prefix: 'CRM'}), 114)
  assert.equal(uniqueKeys([{id: 1, title:'Example', priority:'Low', value:1, customKey:'ABC-102'}, items[1]], 'ABC'), false)
  assert.deepEqual(summarize(items, balanced), summarize(demo.items, balanced))
  assert.ok(validWorkspace({...demo, items, prefix: 'CRM'}))
})
test('balanced release sums only selected items', () => {
  assert.deepEqual(summarize(demo.items, balanced), {
    unit: 'points', capacity: 40, missing: [], effort: 32, value: 510, count: 7, remaining: 8, percent: 80, overloaded: false
  })
})
test('empty scope has full capacity available', () => {
  assert.deepEqual(summarize(demo.items, {...balanced, scope: []}), {
    unit: 'points', capacity: 40, missing: [], effort: 0, value: 0, count: 0, remaining: 40, percent: 0, overloaded: false
  })
})
test('exact capacity is allowed', () => {
  const result = summarize(demo.items, {...balanced, pointCapacity: 32})
  assert.equal(result.overloaded, false)
  assert.equal(result.percent, 100)
})
test('scenario comparison preserves excess points and actual utilization', () => {
  const a = summarize(demo.items, essentials)
  const b = summarize(demo.items, stretch)
  assert.equal(b.effort - a.effort, 11)
  assert.equal(b.value - a.value, 140)
  assert.equal(b.remaining, -7)
  assert.equal(b.overloaded, true)
  assert.equal(b.percent, 117.5)
})
test('duplicate and missing IDs do not inflate totals', () => {
  assert.equal(summarize(demo.items, {...balanced, scope: [101,101,999]}).effort, 8)
})
test('removing an item cleans every scope without mutating the original', () => {
  const changed = removeItem(demo, 101)
  assert.ok(changed.scenarios.every(s => !s.scope.includes(101)))
  assert.equal(summarize(changed.items, changed.scenarios[0]).effort, 24)
  assert.equal(demo.items.length, 12)
})
test('reject invalid stored capacity', () => {
  assert.ok(validWorkspace(demo))
  assert.ok(!validWorkspace({...demo, scenarios: [{...balanced, pointCapacity: 0}]}))
})

test('enterprise and stretch totals match the original demo plans', () => {
  assert.deepEqual(summarize(demo.items, essentials), {
    unit: 'points', capacity: 40, missing: [], effort: 36, value: 435, count: 5, remaining: 4, percent: 90, overloaded: false
  })
  assert.deepEqual(summarize(demo.items, stretch), {
    unit: 'points', capacity: 40, missing: [], effort: 47, value: 575, count: 7, remaining: -7, percent: 117.5, overloaded: true
  })
})

test('capacity changes utilization and balance without changing scope or value', () => {
  const plan = {...balanced, pointCapacity: 30}
  const stats = summarize(demo.items, plan)
  assert.equal(stats.effort, 32)
  assert.equal(stats.value, 510)
  assert.equal(formatUsage(stats.percent), '106.7%')
  assert.equal(balance(stats.remaining), '2 story points over capacity')
  assert.equal(balance(1), '1 story point available')
  assert.equal(balance(-1), '1 story point over capacity')
  assert.equal(balance(0), 'At capacity')
  assert.equal(balance(8), '8 story points available')
})

test('priority has no weight and both endpoints of the value scale count', () => {
  const tasks = [
    {...demo.items[0], priority: 'Low' as const, value: 100},
    {...demo.items[1], priority: 'High' as const, value: 1},
  ]
  const stats = summarize(tasks, balanced)
  assert.equal(stats.value, 101)
  assert.equal(stats.effort, 13)
  assert.deepEqual(summarize(tasks.map(t => ({...t, priority: 'Medium'})), balanced), stats)
})

test('rounding never hides a small excess or implies full capacity prematurely', () => {
  assert.equal(formatUsage(9998 / 9999 * 100), '99.99%')
  assert.equal(formatUsage(10000 / 9999 * 100), '100.01%')
  assert.equal(formatUsage(1 / 9999 * 100), '0.01%')
  assert.equal(formatUsage(100), '100%')
  assert.equal(formatUsage(0), '0%')
  assert.equal(formatUsage(100.0001), '>100%')
  assert.equal(formatUsage(99.9999), '<100%')
  assert.equal(formatUsage(0.0001), '<0.01%')
})

test('switching time units keeps the same scope, load and business value', () => {
  const days = withCapacity(balanced, 'days', 20)
  const hours = withCapacity(days, 'hours', capacityFor(days, 'hours'))
  assert.equal(hours.hourCapacity, 160)
  const d = summarize(demo.items, days)
  const h = summarize(demo.items, hours)
  assert.equal(d.effort, 15.5)
  assert.equal(h.effort, 124)
  assert.equal(h.percent, 77.5)
  assert.equal(d.percent, h.percent)
  assert.equal(d.value, 510)
  assert.equal(h.value, 510)
  assert.equal(capacityStatus(d), '4.5 man-days available')
  assert.equal(capacityStatus(h), '36 man-hours available')
  assert.equal(estimate(demo.items[2], 'days'), 1.5)
})

test('story point and time budgets remain independent and overload is unit-aware', () => {
  const time = withCapacity(balanced, 'days', 14.5)
  const points = withCapacity(time, 'points', 35)
  assert.equal(capacityFor(time, 'points'), 40)
  assert.equal(capacityFor(points, 'hours'), 116)
  assert.equal(capacityStatus(summarize(demo.items, time)), '1 man-day over capacity')
  assert.equal(capacityStatus(summarize(demo.items, points)), '3 story points available')
  assert.equal(capacityStatus(summarize(demo.items, withCapacity(time, 'hours', 123))), '1 man-hour over capacity')
})

test('fractional time adds exactly at the boundary, down to a hundredth of an hour', () => {
  const tasks = [{...demo.items[0], hours: 0.1}, {...demo.items[1], hours: 0.2}]
  const hours = withCapacity(balanced, 'hours', 0.3)
  const days = withCapacity(balanced, 'days', 0.0375)
  for (const plan of [hours, days]) {
    const stats = summarize(tasks, plan)
    assert.equal(stats.percent, 100)
    assert.equal(stats.overloaded, false)
    assert.equal(stats.remaining, 0)
  }
  assert.equal(summarize(tasks, withCapacity(hours, 'hours', 0.29)).remaining, -0.01)
})

test('missing estimates keep value and flag incomplete effort in either direction', () => {
  const tasks = [{...demo.items[0], hours: undefined}, {...demo.items[1], points: undefined}]
  const h = summarize(tasks, withCapacity(balanced, 'hours', 22))
  const p = summarize(tasks, balanced)
  assert.equal(capacityStatus(h), 'At least 2 man-hours over capacity')
  assert.equal(h.missing[0].id, 101)
  assert.equal(p.missing[0].id, 102)
  assert.equal(p.value, 185)
  assert.equal(capacityStatus(p), 'Estimates needed')
  assert.equal(effortDifference(p, summarize(demo.items, balanced)), undefined)
})

test('comparison only subtracts compatible effort', () => {
  const h = summarize(demo.items, withCapacity(balanced, 'hours', 160))
  assert.equal(effortDifference(h, summarize(demo.items, balanced)), undefined)
  assert.equal(effortDifference(h, summarize(demo.items, withCapacity(essentials, 'hours', 160))), -24)
})

test('legacy plans retain custom story point estimates, capacity and selection', () => {
  const legacy = {
    ...demo, items: demo.items.map(({hours, ...i}) => i.id === 101 ? {...i, points: 7} : i),
    scenarios: [{name: 'Pilot', capacity: 27, scope: [101,102]}],
  }
  const data = restoreWorkspace(legacy)!
  assert.equal(data.scenarios[0].pointCapacity, 27)
  assert.equal(summarize(data.items, data.scenarios[0]).effort, 12)
  assert.equal(data.items[0].hours, undefined)
  assert.equal(data.items[1].hours, 24)
  const timed = {...data, scenarios: [withCapacity(data.scenarios[0], 'days', 7.5)]}
  assert.deepEqual(restoreWorkspace(JSON.parse(JSON.stringify(timed))), timed)
})

test('reject invalid units, capacity and estimates in storage', () => {
  for (const hourCapacity of [0, -1, 0.001, Infinity]) {
    assert.equal(validWorkspace({...demo, scenarios: [{...balanced, hourCapacity}]}), false)
  }
  assert.equal(validWorkspace({...demo, items: [{...demo.items[0], hours: -1}]}), false)
  assert.equal(validWorkspace({...demo, items: [{...demo.items[0], hours: undefined, points: undefined}]}), false)
  assert.equal(validWorkspace(JSON.parse(JSON.stringify(demo).replace('"unit":"points"', '"unit":"invalid"'))), false)
})
