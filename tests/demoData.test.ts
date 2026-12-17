import test from 'node:test'
import assert from 'node:assert/strict'
import {demoChanges,prepareWorkspace} from '../src/demoData.ts'
import {demo,itemKey,validWorkspace,type Item} from '../src/model.ts'
import {review} from '../src/requirements.ts'

for (const project of ['main','demo']) {
  test(project+' clears only samples and restores the original scenarios without duplicates',()=>{
    const initial=prepareWorkspace(project)
    const snapshot=structuredClone(initial)
    const empty=demoChanges(initial,project,false).workspace
    assert.deepEqual(initial,snapshot)
    assert.equal(empty.items.length,0)
    assert.equal(empty.scenarios.length,1)
    assert.equal(empty.scenarios[0].scope.length,0)
    assert.ok(validWorkspace(empty))
    assert.deepEqual(prepareWorkspace(project,empty),empty)
    const reset=demoChanges(empty,project,true).workspace
    assert.deepEqual(reset.scenarios,initial.scenarios)
    assert.deepEqual(reset.items.map(i=>i.id),initial.items.map(i=>i.id))
    assert.ok(validWorkspace(reset))
    assert.deepEqual(demoChanges(reset,project,true).workspace,reset)
    if(project==='main') assert.equal(review(reset.items.find(i=>i.id===103)?.spec).score,100)
  })
}
test('legacy migration protects renamed tasks and imports while tracking later sample edits',()=>{
  const data=structuredClone(demo)
  data.items[0].title='My own feature'
  data.items[1].origin={system:'Jira',instance:'A',batch:'B',date:'2026',baseline:{},raw:{},columns:{}}
  const tagged=prepareWorkspace('main',data)
  tagged.items[2].title='Edited example'
  const {workspace,removed}=demoChanges(tagged,'main',false)
  assert.deepEqual(workspace.items,data.items.slice(0,2))
  assert.ok(removed.some(i=>i.title==='Edited example'))
  const reset=demoChanges(workspace,'main',true).workspace
  assert.ok(validWorkspace(reset))
  assert.equal(reset.items.length,14)
  assert.deepEqual(reset.items.slice(0,2),workspace.items)
  assert.ok(reset.scenarios.filter(s=>s.sample).every(s=>!s.scope.includes(101)&&!s.scope.includes(102)))
})
test('mixed plans, custom keys, history and user requirements survive both actions',()=>{
  const initial=prepareWorkspace('main')
  const own:Item={id:113,title:'My task',points:2,priority:'High',spec:initial.items[0].spec}
  initial.items.unshift(own)
  initial.nextId=114
  initial.batches=[]
  initial.templates=[]
  initial.prefix='CRM'
  initial.scenarios[1].scope.push(113)
  assert.ok(!demo.scenarios[1].scope.includes(113))
  initial.active=1
  const cleared=demoChanges(initial,'main',false).workspace
  assert.deepEqual(cleared.scenarios[cleared.active].scope,[113])
  assert.deepEqual(cleared.items,[own])
  const restored=demoChanges({...cleared,items:[{...own,customKey:'CRM-101'}]},'main',true).workspace
  assert.equal(restored.batches,initial.batches)
  assert.equal(restored.templates,initial.templates)
  assert.deepEqual(restored.items[0].spec,own.spec)
  assert.equal(itemKey(restored.items[0],restored.prefix),'CRM-101')
  assert.equal(new Set(restored.scenarios.map(s=>s.name)).size,4)
  assert.ok(validWorkspace(restored))
  assert.equal(restored.scenarios[restored.active].name,'Enterprise essentials')
  assert.deepEqual(restored.scenarios[restored.active].scope,[113])
  assert.deepEqual(demoChanges(restored,'main',true).workspace,restored)
})
