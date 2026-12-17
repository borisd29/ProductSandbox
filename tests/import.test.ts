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
test('unkeyed manual imports require a decision and can be linked without duplication',()=>{
  const o=options([['Title','Business value'],['Manual request','71']])
  o.settings.system='Manual'
  const w=save(o)
  assert.throws(()=>save(o,w))
  o.choices[0]='link'
  const next=save(o,w)
  assert.equal(next.items.length,w.items.length)
  assert.equal(next.batches?.[0].updated,0)
})
test('minute decimal estimates, confidence scales and fractional points remain distinct',()=>{
  const o=options([['Title','Story Points','Confidence','Remaining estimate'],['Feature','2,5','0,9','3600']])
  o.settings.unit='Seconds'
  o.settings.confidence='Fraction'
  const i=save(o).items[0]
  assert.equal(i.hours,1)
  assert.equal(i.points,2.5)
  assert.equal(get(i,'confidence'),'90')
})
test('templates never infer numeric Jira IDs from samples',()=>{
  const o=options([['Summary','customfield_10016'],['Test','3']])
  const t={name:'Trial',id:'1',fields:['title','points'],headers:fingerprint(o.headers),settings:o.settings}
  assert.equal(suggest(o.headers,o.rows)[1].field,'')
  assert.equal(suggest(o.headers,o.rows,t)[1].field,'points')
})
test('unknown dates and conflicting mappings fail before persistence',()=>{
  assert.throws(()=>save(options([['Title','Due date'],['Trial','2026-02-31']])))
  assert.throws(()=>save(options([['Title','Story points','Points'],['Trial','2','3']])))
})
test('updated acceptance criteria replace only untouched examples and leave edited ones unverified',()=>{
  const o=options()
  const w=save(o)
  const update=options()
  update.rows=update.rows.map(r=>[...r])
  update.rows[0][8]='Given one When two Then three'
  const first=save(update,w)
  assert.equal(first.items[0].spec?.criteria.length,1)
  assert.equal(first.items[0].spec?.criteria[0].then,'three')
  w.items[0].spec!.criteria[0].then='Local acceptance decision'
  const second=save(update,w)
  assert.equal(second.items[0].spec?.criteria[0].then,'Local acceptance decision')
  assert.equal(second.items[0].spec?.criteria[1].verified,false)
})
test('XLSX handles sheet selection, shared strings, cached values, sparse rows and date serials',async()=>{
  const {unzipSync,zipSync,strToU8,strFromU8}=await import('fflate')
  const files=unzipSync(excel([['First']]))
  const add=(name:string,tag:string,xml:string)=>files[name]=strToU8(strFromU8(files[name]).replace('</'+tag+'>',xml+'</'+tag+'>'))
  add('xl/workbook.xml','sheets','<sheet name="Second" sheetId="2" r:id="rId2"/>')
  add('xl/_rels/workbook.xml.rels','Relationships','<Relationship Id="rId2" Target="worksheets/sheet2.xml"/>')
  files['xl/styles.xml']=strToU8('<styleSheet><cellXfs><xf numFmtId="14"/></cellXfs></styleSheet>')
  files['xl/sharedStrings.xml']=strToU8('<sst><si><t>Тест</t></si></sst>')
  files['xl/worksheets/sheet2.xml']=strToU8('<worksheet><sheetData><row r="2"><c r="A2" t="s"><v>0</v></c><c r="C2" s="0"><v>45292</v></c><c r="D2"><f>2+2</f><v>4</v></c><c r="E2"><f>2+2</f></c></row></sheetData></worksheet>')
  const book=read(zipSync(files),true)
  assert.deepEqual(book.sheets[1],{name:'Second',rows:[[],['Тест','','2024-01-01','4','']]})
})

test('employee portal samples preserve blank Excel cells, identities, units and dependencies',()=>{
  const grid=examples['portal.xlsx']
  assert.deepEqual(read(excel(grid),true).sheets[0].rows,grid)
  assert.deepEqual(csv(safeCSV(examples['portal.csv'])).sheets[0].rows,grid)
  const o=options(grid)
  assert.ok(o.fields.every(k=>k!=='skip'))
  const saved=save(o)
  assert.deepEqual(saved.batches?.[0].projects,['ESS'])
  assert.deepEqual(relationIndex(saved.items).needs.get(saved.items[1].id),[])
  assert.deepEqual(relationIndex(saved.items).needs.get(saved.items[0].id),['ESS-22'])
  const copy=save(options(examples['portal-updated.csv']),saved)
  assert.equal(copy.items.length,saved.items.length)
  assert.equal(copy.batches?.[0].updated,2)
  assert.equal(copy.items[0].points,8)
  const custom=examples['portal-custom.csv']
  assert.equal(suggest(custom[0],custom.slice(1)).at(-1)?.level,'Unmapped')
})
test('unkeyed duplicate titles in the same file require a decision without mutating data',()=>{
  const o=options([['Summary'],['Нов отчет'],[' НОВ ОТЧЕТ ']])
  const rows=plan(demo,o)
  assert.ok(rows[1].warnings.length)
  assert.throws(()=>applyImport(demo,rows,o,'duplicate',''))
  o.choices[1]='skip'
  assert.equal(save(o).items.length,demo.items.length+1)
})
test('ambiguous stored IDs block updates instead of choosing the last match',()=>{
  const data=save()
  data.items[1].info!.issueId=data.items[0].info!.issueId
  assert.match(plan(data,options())[0].errors.join(' '),/Duplicate source/)
  assert.throws(()=>save(options(),data))
})
test('an explicit local Unassigned priority survives unchanged imports and triggers review on changes',()=>{
  const data=save()
  data.items[0].priority='Unassigned'
  assert.equal(save(options(),data).items[0].priority,'Unassigned')
  const rows=structuredClone(examples['jira.csv'])
  rows[1][4]='Medium'
  const result=plan(data,options(rows))
  assert.ok(result[0].conflicts.includes('priority'))
  assert.ok(result[0].errors.length)
})
test('only a confirmed import updates the exact mapping template and records partial undo',()=>{
  const o=options()
  const t={id:'a',headers:fingerprint(o.headers),fields:o.fields,settings:o.settings,name:'Weekly'}
  const data={...demo,templates:[t,{...t,id:'b'}]}
  const rows=plan(data,o)
  const saved=applyImport(data,rows,o,'weekly.csv',t.name,t.id)
  assert.equal(saved.templates?.[0].lastUsed,o.date)
  assert.equal(saved.templates?.[1].lastUsed,undefined)
  assert.ok(!('lastUsed' in t))
  saved.items[0].title='Keep this local edit'
  const undone=undoImport(saved,saved.batches![0],true)
  assert.equal(undone.batches![0].retained,1)
  assert.equal(undone.items[0].title,'Keep this local edit')
})
test('empty, malformed and binary files cannot produce a committed import',()=>{
  assert.equal(csv('').sheets[0].rows.length,0)
  assert.throws(()=>csv('Title,Summary\n"unclosed,test'))
  assert.throws(()=>read(new Uint8Array([0,1,2]),false))
  assert.throws(()=>applyImport(demo,[],options(),'empty',''))
})
