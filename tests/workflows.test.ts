import test from 'node:test'
import assert from 'node:assert/strict'
import {summarize,validWorkspace,type Item} from '../src/model.ts'
import {scopeChecks} from '../src/schema.ts'
import {defaults,rate,release,ranked} from '../src/scoring.ts'
import {priorityDemo} from '../src/samples.ts'
import {review} from '../src/requirements.ts'

const items:Item[]=[
  {id:1,title:'Epic',priority:'High',points:20,info:{key:'WK-1'}},
  {id:2,title:'Story',priority:'High',points:8,info:{key:'WK-2',parent:'WK-1'}},
  {id:3,title:'Task',priority:'High',points:5,info:{key:'WK-3',parent:'WK-2'}},
  {id:4,title:'Support',priority:'Low',info:{key:'WK-4',depends:'WK-3'}}
]
const plan={...priorityDemo().scenarios[0],scope:[1,2,3],pointCapacity:5}

test('count only selected descendants through nested parents and retain all selected IDs',()=>{
  assert.equal(summarize(items,plan).effort,5)
  assert.equal(summarize(items,{...plan,scope:[1,3]}).effort,5)
  assert.equal(summarize(items,{...plan,scope:[1]}).effort,20)
  const preview=release(items,{...plan,scope:[1]},[2,3],false,false)
  assert.equal(preview.stats.remaining,0)
  assert.deepEqual(preview.plan.scope,[1,2,3])
  assert.deepEqual(preview.stats,summarize(items,preview.plan))
  assert.equal(preview.excluded.size,2)
  assert.equal(summarize(items,{...plan,unit:'hours'}).missing.length,1)
})
test('unresolved, out-of-scope and circular dependencies are visible, with no arbitrary lookup',()=>{
  assert.match(scopeChecks(items,[4]).conflicts.join(' '),/outside/)
  assert.equal(scopeChecks(items,[3,4]).conflicts.length,0)
  const circular=structuredClone(items)
  circular[2].info!.depends='WK-4'
  assert.equal(scopeChecks(circular,[3,4]).conflicts.length,2)
  circular[0].info!.parent='WK-3'
  assert.match(scopeChecks(circular,[1,2,3]).conflicts.join(' '),/circular parent/)
  assert.match(scopeChecks([...items,{...items[2],id:5}],[3,4]).conflicts.join(' '),/ambiguous/)
})
test('synthetic portal has both reviewed and incomplete records and real capacity pressure',()=>{
  const data=priorityDemo()
  assert.ok(validWorkspace(data))
  assert.ok(data.items.some(i=>review(i.spec).complete))
  assert.ok(data.items.some(i=>!review(i.spec).complete))
  assert.ok(ranked(data.items,'RICE').some(r=>r.rank===1))
  assert.ok(scopeChecks(data.items,data.scenarios[0].scope).conflicts.length)
  assert.ok(summarize(data.items,data.scenarios[0]).overloaded)
})
test('zero capacity is rejected, and malformed weights never produce a numeric score',()=>{
  const data=priorityDemo()
  data.scenarios[0].pointCapacity=0
  assert.equal(validWorkspace(data),false)
  assert.ok(Number.isFinite(summarize(data.items,data.scenarios[0]).percent))
  const p=structuredClone(defaults)
  p.models[0].criteria[0].weight=1
  assert.equal(rate(data.items[0],'Weighted',p).score,undefined)
})

test('release preview excludes missing parent estimates and still checks capacity for other work',()=>{
  const mixed=structuredClone(items)
  mixed[0].points=undefined
  mixed[3].points=2
  const preview=release(mixed,{...plan,scope:[1]},[3],false,false)
  assert.equal(preview.stats.effort,5)
  assert.equal(preview.stats.missing.length,0)
  assert.ok(!preview.warnings.some(w=>w.startsWith('Estimate needed')))
  const next=release(mixed,{...preview.plan,pointCapacity:7},[4],true,true)
  assert.deepEqual(next.added,[4])
  assert.equal(next.stats.remaining,0)
})
