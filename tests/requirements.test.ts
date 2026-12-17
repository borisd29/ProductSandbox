import test from 'node:test'
import assert from 'node:assert/strict'
import { demo, removeItem, restoreWorkspace, summarize } from '../src/model.ts'
import { blankRequirements, categoryIds, needsReview, review, searchFeatures, seedExamples } from '../src/requirements.ts'

test('feature search matches title words and display or imported keys, prioritizing exact IDs', () => {
  const items = [...demo.items, {...demo.items[0], id: 200, customKey:'CRM-1', info:{key:'JIRA-42'}}]
  const ids = (q: string) => searchFeatures(items, 'CRM', q).map(i => i.id)
  assert.deepEqual(ids('  csv REPORT '), [103])
  assert.equal(ids('crm-1')[0], 200)
  assert.deepEqual(ids('jira-42'), [200])
  assert.deepEqual(ids('crm-101'), [101])
  assert.deepEqual(ids('nothing here'), [])
  assert.deepEqual(ids(' '), items.map(i => i.id))
})

test('all ten unassessed categories count, including on an empty story', () => {
  const result = review()
  assert.equal(result.applicable, 10)
  assert.equal(result.unassessed, 10)
  assert.equal(result.score, 0)
  assert.equal(result.complete, false)
  assert.ok(result.tips.some(t => t.target === 'benefit'))
  assert.ok(result.tips.some(t => t.target === 'criteria'))
})
test('exclusions with or without a reason reduce the denominator', () => {
  const spec = blankRequirements()
  spec.coverage = {
    happy: {status:'covered'}, access: {status:'missing'},
    recovery: {status:'excluded',reason:'   '},
    approval: {status:'excluded',reason:'No decisions required'},
  }
  const r = review(spec)
  assert.deepEqual([r.covered,r.missing,r.unassessed,r.excluded,r.applicable,r.score], [1,1,6,2,8,13])
  assert.ok(!r.tips.some(t => t.target === 'recovery'))
  assert.ok(r.tips.some(t => t.target === 'access'))
  assert.ok(!r.tips.some(t => t.target === 'approval'))
  assert.deepEqual(review(spec),r)
})
test('zero applicable categories has no percentage and requires a review', () => {
  const spec = blankRequirements()
  for (const id of categoryIds) spec.coverage[id] = {status:'excluded'}
  assert.equal(review(spec).score, null)
  assert.equal(review(spec).complete, false)
  assert.ok(review(spec).tips.some(t => t.target === 'checklist'))
})
test('full coverage cannot hide an incomplete story, a partial criterion or an unverified example', () => {
  const spec = structuredClone(seedExamples(demo.items)[2].spec!)
  assert.equal(review(spec).score, 100)
  assert.ok(review(spec).complete)
  spec.story.role = ' '
  assert.equal(review(spec).complete, false)
  spec.story.role = 'manager'
  spec.criteria[0].verified = false
  assert.equal(review(spec).complete, false)
  spec.criteria[0].verified = true
  spec.criteria[0].then = ' '
  assert.equal(review(spec).score, 100)
  assert.equal(review(spec).complete, false)
  spec.criteria = []
  assert.equal(review(spec).complete, false)
})
test('v0.1 plans retain scope, capacity, custom keys and effort after example initialization', () => {
  const old = structuredClone(demo)
  old.items[1].customKey = 'TEAM-7'
  old.scenarios[0].unit = 'days'
  const restored = restoreWorkspace(JSON.parse(JSON.stringify(old)))!
  const items = seedExamples(restored.items)
  assert.equal(items[1].customKey, 'TEAM-7')
  assert.equal(items[1].spec, undefined)
  assert.equal(review(items[0].spec).score,67)
  const plan = restored.scenarios[0]
  assert.deepEqual(needsReview(items, plan.scope).map(i => i.id),[101,102,105,107,108,112])
  assert.deepEqual(plan.scope, old.scenarios[0].scope)
  assert.deepEqual(summarize(items,plan),summarize(old.items,old.scenarios[0]))
})
test('saved edits survive a reload and key change, deleting removes the associated spec', () => {
  const items = seedExamples(demo.items)
  const spec = blankRequirements()
  spec.story.goal = 'to see my own work'
  items[0] = {...items[0], spec, customKey:'WORK-1'}
  const restored = restoreWorkspace(JSON.parse(JSON.stringify({...demo, items})))!
  assert.deepEqual(seedExamples(restored.items)[0].spec, spec)
  const cleaned = removeItem(restored,101)
  assert.ok(cleaned.items.every(i => i.id !== 101))
  assert.ok(cleaned.scenarios.every(s => !s.scope.includes(101)))
  assert.equal(seedExamples([{...items[1],id:103,title:'My own item'}])[0].spec, undefined)
})
