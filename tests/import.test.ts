import test from 'node:test'
import assert from 'node:assert/strict'
import {csv,excel,read,safeCSV,type Grid} from '../src/files.ts'
import {blankSettings,conflicts,fingerprint,suggest,templateMatch} from '../src/mapping.ts'
import {applyImport,plan,undoImport,type Options} from '../src/importer.ts'
import {demo,restoreWorkspace} from '../src/model.ts'
import {get,relationIndex} from '../src/schema.ts'
import {examples} from '../src/samples.ts'
import {readFileSync} from 'node:fs'

function options(grid:Grid=examples['jira.csv']):Options{
  const [headers,...rows]=grid
  return {headers,fields:suggest(headers,rows).map(a=>a.field||'skip'),rows,settings:{...blankSettings(),system:'Jira',instance:'team'},choices:{},strategy:'Add and update',date:'2026',batch:'batch',confirmed:false}
}
function save(o=options(),data=demo){return applyImport(data,plan(data,o),o,'sample','')}
test('quoted, multilingual CSV with BOM, delimiter, escaped quotes, line breaks and repeated headers',()=>{
  const text='\uFEFFSummary;Labels;Labels\r\n"Задача, ""едно""\r\nОще";A;B'
  const b=csv(text)
  assert.equal(b.delimiter,';')
  const item=save(options(b.sheets[0].rows)).items[0]
  assert.equal(get(item,'labels'),'A\nB')
  assert.match(item.title,/"едно"/)
  assert.equal(csv('A\tB\n1\t2').delimiter,'\t')
  assert.equal(read(Uint8Array.from([0xc0]),false,'','windows-1251').sheets[0].rows[0][0],'А')
})
test('Excel round trip preserves text and never evaluates formula-like cells',()=>{
  const g=[['A','B'],['=1+1','Я & "<>']]
  assert.deepEqual(read(excel(g),true).sheets[0].rows,g)
  assert.throws(()=>read(new Uint8Array(10),true))
})
test('spreadsheet exports neutralize formula injection',()=>{
  const encoded=safeCSV([['@bad','+1',' =x','-cmd']])
  assert.equal(encoded.match(/'/g)?.length,4)
})
test('Jira matching, aliases, fuzzy review and ambiguous duplicate fields',()=>{
  const f=suggest(['Custom field (Story Points)','story_point_estimate','Заглавие','customfield_10016','Summry','Статус'],[])
  assert.deepEqual(f.map(x=>x.field),['points','points','title','','title','status'])
  assert.equal(f[4].level,'Medium')
  assert.ok(conflicts(f.map(x=>x.field))[0])
  assert.ok(!conflicts(['sprint','sprint'])[0])
})
test('templates only match their source and preserve duplicate column order',()=>{
  const o=options()
  const t={name:'ABC',id:'1',fields:o.fields,headers:fingerprint(o.headers),settings:o.settings}
  assert.equal(templateMatch(o.headers,[t],o.settings).score,1)
  assert.equal(templateMatch(o.headers,[t],{...o.settings,instance:'another'}),undefined)
  assert.equal(suggest(o.headers,o.rows,t)[0].level,'High')
})
test('manual title-only items survive reload without fabricated estimates or scores',()=>{
  const w=save(options([['Title'],['New']]))
  assert.ok(restoreWorkspace(JSON.parse(JSON.stringify(w))))
  assert.equal(w.items[0].value,undefined)
  assert.equal(w.items[0].points,undefined)
})
test('missing titles, negative estimates and duplicate IDs block confirmation',()=>{
  for(const g of [examples['missing.csv'],examples['duplicates.csv'],[['Summary','Story points'],['X','-3']]])assert.throws(()=>save(options(g)))
})
test('reimport is idempotent and preserves local changes and scope',()=>{
  const w=save()
  w.items[0].value=60
  const again=save(options(),w)
  assert.equal(again.batches?.[0].updated,0)
  assert.deepEqual(again.items,w.items)
  const o=options(examples['updated.csv'])
  assert.throws(()=>save(o,again))
  o.choices.all='local'
  const final=save(o,again)
  assert.equal(final.items[0].value,60)
  assert.equal(final.items[0].points,8)
  assert.equal(final.items[0].spec?.criteria[0].verified,false)
  assert.deepEqual(final.scenarios,demo.scenarios)
  o.choices.all='source'
  assert.equal(save(o,again).items[0].value,85)
})
test('reliable ID survives Jira key changes and hierarchy resolves forward references',()=>{
  const o=options([['Summary','Issue id','Issue key','Parent','Is blocked by'],['Task','2','J-2','J-1','J-1'],['Epic','1','J-1']])
  const w=save(o)
  const refs=relationIndex(w.items)
  assert.equal(refs.parents.get(w.items[1].id)?.[0].title,'Task')
  assert.deepEqual(refs.needs.get(w.items[0].id),['J-1'])
  o.rows[0][2]='J-12'
  assert.equal(save(o,w).items.length,w.items.length)
})
test('undo restores changes and protects later edits and release selections',()=>{
  const w=save(),b=w.batches![0]
  assert.deepEqual(undoImport(w,b).items,demo.items)
  const changed=save(options(examples['updated.csv']),w)
  assert.deepEqual(undoImport(changed,changed.batches![0]).items,w.items)
  w.items[0].title='Edited'
  assert.throws(()=>undoImport(w,b))
  assert.equal(undoImport(w,b,true).items[0].title,'Edited')
})
test('navigation and dependencies exclude obsolete modules',()=>{
  assert.doesNotMatch(readFileSync('src/App.tsx','utf8')+readFileSync('package.json','utf8'),/Agent Scenarios|web-llm|PolicyPatch|RoleView|Decision Log/)
})
