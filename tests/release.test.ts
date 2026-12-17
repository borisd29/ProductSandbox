import test from 'node:test'
import assert from 'node:assert/strict'
import {fromBackup} from '../src/backup.ts'
import {demo,summarize,type Item} from '../src/model.ts'
import {defaults,rate,release,ranked} from '../src/scoring.ts'
import {scopeChecks} from '../src/schema.ts'
import {applyImport,plan,undoImport,type Options} from '../src/importer.ts'
import {blankSettings,templateMatch,fingerprint,suggest} from '../src/mapping.ts'
import {safeCSV,csv} from '../src/files.ts'
import {priorityDemo} from '../src/samples.ts'

const feature:Item={id:1,title:'New form',priority:'High',points:4,value:85,
  info:{reach:'750',impact:'0.5',confidence:'72',effort:'1.5',effortUnit:'Person-months',
    iceImpact:'9',iceConfidence:'6',ease:'4',wsValue:'13',criticality:'5',risk:'3',size:'3',
    customer:'7',complexity:'4',moscow:'Must Have'}}

test('independent reference results for all six frameworks and a custom weighted model',()=>{
  assert.equal(rate(feature,'RICE').score,180)
  assert.equal(rate(feature,'ICE').score,216)
  assert.equal(rate(feature,'WSJF').score,7)
  assert.equal(rate(feature,'MoSCoW').category,'Must Have')
  assert.equal(rate(feature,'Value vs Effort').category,'Quick Wins')
  const p=structuredClone(defaults)
  const [benefit,cost]=p.models[0].criteria
  Object.assign(benefit,{min:1,max:9,weight:70})
  Object.assign(cost,{min:2,max:10,weight:30})
  assert.equal(rate(feature,'Weighted',p).score,75)
  const rows=ranked([feature,{...feature,id:2},{...feature,id:3,info:{}}],'Weighted',p)
  assert.deepEqual(rows.map(r=>r.rank),[1,1,undefined])
})
test('unrepresentable WSJF and weighted ranges never produce infinite scores',()=>{
  const p=structuredClone(defaults)
  p.wsjfScale='1e+308,3,5'
  assert.equal(rate({...feature,info:{...feature.info,wsValue:'1e+308',risk:'1e+308'}},'WSJF',p).score,undefined)
  Object.assign(p.models[0].criteria[0],{min:-1e308,max:1e308})
  assert.equal(rate(feature,'Weighted',p).score,undefined)
  for(const effort of ['0','-1','NaN','Infinity','1e-320',''])assert.equal(rate({...feature,info:{...feature.info,effort}},'RICE').score,undefined)
})
const hierarchy:Item[]=[
  {...feature,points:12,info:{key:'P-1'}},
  {...feature,id:2,points:8,info:{key:'P-2',parent:'P-1'}},
  {...feature,id:3,points:4,info:{key:'P-3',parent:'P-2'}},
  {...feature,id:4,points:6,info:{key:'P-4',parent:'P-1'}},
]
test('capacity filter replaces a selected ancestor and rolls back an oversized sibling',()=>{
  const scenario={...demo.scenarios[0],scope:[1],pointCapacity:4}
  const result=release(hierarchy,scenario,[4,3],true,true)
  assert.deepEqual(result.added,[3])
  assert.deepEqual(result.skipped,[4])
  assert.equal(result.stats.remaining,0)
  assert.deepEqual(result.stats,summarize(hierarchy,result.plan))
  const leaves=release(hierarchy,{...scenario,scope:[]},[1,3],true,true)
  assert.deepEqual(leaves.added,[3])
  assert.equal(leaves.hasParentChoice,true)
})
test('a removed parent leaves an actionable warning and the child estimate intact',()=>{
  const rest=hierarchy.slice(1)
  assert.match(scopeChecks(rest,[2]).conflicts.join(' '),/parent reference \(P-1\)/)
  assert.equal(summarize(rest,{...demo.scenarios[0],scope:[2]}).effort,8)
})
const options:Options={headers:['Summary','Issue key','Confidence'],fields:['title','key','confidence'],
  rows:[['Check identity','ABC-1','0.29']],settings:{...blankSettings(),system:'Jira',instance:'A',confidence:'Fraction'},
  strategy:'Add and update',choices:{},batch:'first',date:'',confirmed:false}
test('history and source use confirmation time, fraction conversion is exact, undo protects later edits',()=>{
  const date='2026-03-01T10:00:00.000Z'
  const saved=applyImport(demo,plan(demo,options),{...options,date},'test.csv','')
  assert.equal(saved.batches![0].date,date)
  assert.equal(saved.items[0].origin!.date,date)
  assert.equal(saved.items[0].info!.confidence,'29')
  saved.items[0].value=95
  assert.throws(()=>undoImport(saved,saved.batches![0]))
  assert.equal(undoImport(saved,saved.batches![0],true).items[0].value,95)
})
test('matching keys in two Jira instances keep distinct IDs and do not overwrite local edits',()=>{
  const saved=applyImport(demo,plan(demo,options),options,'test.csv','')
  const other={...options,batch:'second',settings:{...options.settings,instance:'B'}}
  const [row]=plan(saved,other)
  assert.equal(row.status,'New')
  assert.notEqual(row.item.id,saved.items[0].id)
  assert.equal(plan(saved,options)[0].status,'Unchanged')
})
test('templates retain existing columns and leave a new Jira field unmapped',()=>{
  const t={id:'a',name:'Test',headers:fingerprint(options.headers),fields:options.fields,settings:options.settings}
  const headers=['Issue key','Summary','Confidence','customfield_10852']
  assert.equal(templateMatch(headers,[t],options.settings).score,0.75)
  assert.deepEqual(suggest(headers,[],t).map(s=>s.field),['key','title','confidence',''])
  assert.throws(()=>plan(demo,{...options,fields:['skip','key','confidence']}))
})
test('backup validation rejects malformed settings, verification flags, templates and stale scope IDs',()=>{
  const encode=(workspace:unknown)=>JSON.stringify({version:1,workspace})
  const original=priorityDemo()
  assert.deepEqual(fromBackup(encode(original)),JSON.parse(JSON.stringify(original)))
  assert.throws(()=>fromBackup(encode({...demo,preferences:{...defaults,models:[]}})))
  assert.throws(()=>fromBackup(encode({...demo,templates:[{headers:[],fields:[],settings:{values:{}}}]})))
  assert.throws(()=>fromBackup(encode({...demo,scenarios:[{...demo.scenarios[0],scope:[999]}]})))
  assert.throws(()=>fromBackup(encode(original).replace(/"verified":(true|false)/,'"verified":"false"')))
})
test('CSV export quotes delimiters and neutralizes formula prefixes, including leading space',()=>{
  const row=[' =1','+1','-1','@A','\t=2','＝1','safe, "note"']
  assert.deepEqual(csv(safeCSV([row])).sheets[0].rows[0],row.map((v,i)=>i===6?v:"'"+v))
})
