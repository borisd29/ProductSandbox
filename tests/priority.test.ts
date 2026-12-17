import test from 'node:test'
import assert from 'node:assert/strict'
import {demo,type Item} from '../src/model.ts'
import {priorityDemo} from '../src/samples.ts'
import {defaults,rate,readiness,ranked,release,scoreInput,validModel,defaultModel} from '../src/scoring.ts'
import {groups,put} from '../src/schema.ts'
import {blankRequirements} from '../src/requirements.ts'

const feature:Item={...demo.items[0],info:{reach:'1000',impact:'2',confidence:'80',effort:'4',effortUnit:'Person-months'}}
test('RICE uses percent and accepts explicit zero confidence',()=>{
  assert.equal(rate(feature,'RICE').score,400)
  assert.equal(rate(put(feature,'confidence','0'),'RICE').score,0)
  assert.equal(rate(put(feature,'confidence',''),'RICE').score,undefined)
})
test('unknown effort units and zero denominators are incomplete, adapted RICE is opt-in',()=>{
  const hours=put(feature,'effortUnit','Hours')
  assert.equal(rate(hours,'RICE').score,undefined)
  assert.equal(rate(hours,'RICE',{...defaults,ricePoints:true}).score,200)
  assert.equal(rate(put(feature,'effort','0'),'RICE').score,undefined)
})
test('ICE uses independent scales and multiplication',()=>{
  assert.equal(rate(feature,'ICE').score,undefined)
  const i={...feature,info:{iceImpact:'8',iceConfidence:'7',ease:'5'}}
  assert.equal(rate(i,'ICE').score,280)
  assert.equal(rate(i,'ICE',{...defaults,iceMax:5}).score,undefined)
})
test('WSJF combines three factors and optionally uses story points',()=>{
  const i={...feature,info:{wsValue:'8',criticality:'5',risk:'3',size:'2',opportunity:'3'}}
  assert.equal(rate(i,'WSJF').score,8)
  assert.equal(rate(i,'WSJF',{...defaults,wsjfPoints:true}).score,2)
  assert.equal(rate(put(i,'size','0'),'WSJF').score,undefined)
})
test('MoSCoW categories have no numeric score and priority does not imply a category',()=>{
  assert.equal(rate(feature,'MoSCoW').category,undefined)
  const r=rate(put(feature,'moscow',groups[0]),'MoSCoW')
  assert.equal(r.category,'Must Have')
  assert.equal(r.score,undefined)
})
test('MoSCoW explains each commitment and prompts for missing categories',()=>{
  const explanations=groups.map(group=>rate(put(feature,'moscow',group),'MoSCoW').explain)
  assert.equal(new Set(explanations).size,4)
  assert.ok(explanations.every(Boolean))
  assert.match(rate(feature,'MoSCoW').explain,/Choose a category/)
})
test('matrix thresholds and incomplete inputs',()=>{
  assert.equal(rate({...feature,value:60,points:5},'Value vs Effort').category,'Quick Wins')
  assert.equal(rate(feature,'Value vs Effort').category,'Major Projects')
  assert.equal(rate({...feature,value:undefined},'Value vs Effort').category,undefined)
})
test('weighted scoring normalizes both directions and checks weights',()=>{
  assert.equal(rate({...feature,info:{customer:'10',complexity:'10'}},'Weighted').score,60)
  assert.equal(rate({...feature,info:{customer:'10',complexity:'1'}},'Weighted').score,100)
  assert.ok(!validModel({...defaultModel,criteria:[defaultModel.criteria[0]]}))
})
test('ties use competition ranks and missing data is excluded from readiness',()=>{
  const rows=ranked([feature,{...feature,id:200},{...scoreInput(feature,'impact','1'),id:201},demo.items[2]],'RICE')
  assert.deepEqual(rows.map(r=>r.rank),[1,1,3,undefined])
  assert.deepEqual(readiness(rows),{complete:3,incomplete:1,percent:75})
})
test('what-if changes and SpecProof readiness are independent',()=>{
  const edited=scoreInput({...feature,spec:blankRequirements()},'confidence','40')
  assert.equal(rate(edited,'RICE').score,200)
  assert.equal(rate(feature,'RICE').score,400)
  assert.equal(rate({...feature,spec:blankRequirements()},'RICE').score,400)
})
test('release preview adds blockers within capacity, rejects unknown units and keeps original selection',()=>{
  const data=priorityDemo()
  const plan={...data.scenarios[0],scope:[],pointCapacity:13}
  assert.deepEqual(release(data.items,plan,[4],true,true).plan.scope,[3,4])
  assert.deepEqual(release(data.items,{...plan,pointCapacity:10},[4],true,true).plan.scope,[])
  assert.deepEqual(release(data.items,{...plan,unit:'hours'},[4],true,true).plan.scope,[])
  assert.deepEqual(release(data.items,plan,[1,2],false,true).plan.scope,[2])
  assert.deepEqual(plan.scope,[])
})
test('fractional story points are counted without rounding to whole tasks',()=>{
  const plan={...demo.scenarios[0],scope:[]}
  const result=release([{...feature,points:2.5}],plan,[feature.id],false,true)
  assert.equal(result.stats.effort,2.5)
  assert.equal(result.stats.remaining,37.5)
})

test('release preview distinguishes duplicates from additions per release',()=>{
  const before=structuredClone(demo)
  const mixed=release(demo.items,demo.scenarios[0],[101,104,101],false,true)
  assert.deepEqual(mixed.alreadyIncluded,[101])
  assert.deepEqual(mixed.added,[104])
  assert.equal(mixed.existing.effort,32)
  assert.equal(mixed.stats.effort,40)
  const unchanged=release(demo.items,demo.scenarios[2],[101,104],false,true)
  assert.deepEqual(unchanged.alreadyIncluded,[101,104])
  assert.deepEqual(unchanged.added,[])
  assert.deepEqual(unchanged.plan,demo.scenarios[2])
  assert.deepEqual(demo,before)
})
test('capacity filter explains skipped items and distinguishes required work',()=>{
  const data=priorityDemo()
  const plan={...data.scenarios[0],scope:[],pointCapacity:10}
  const result=release(data.items,plan,[4],true,true)
  assert.deepEqual(result.skipped,[4])
  assert.deepEqual(result.added,[])
  assert.ok(result.warnings.some(w=>w.includes('Not enough capacity')))
  const fits=release(data.items,{...plan,pointCapacity:13},[4],true,true)
  assert.deepEqual(fits.added,[3,4])
  assert.deepEqual(fits.alreadyIncluded,[])
})
