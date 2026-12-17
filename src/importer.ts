import { itemKey, priorities, type Workspace, type Item } from './model.ts'
import { blankRequirements } from './requirements.ts'
import { conflicts,defaultValue } from './mapping.ts'
import {get,put,names,numeric,multiple,relationIndex,groups,split,type Settings,type Batch,type Values} from './schema.ts'
import type {Grid} from './files.ts'

export const strategies=['Add and update','Add new only','Update existing only','Review individually']
export type Options={headers:string[];fields:string[];settings:Settings;rows:Grid;strategy:string;choices:Values;batch:string;date:string;confirmed:boolean}
export type Result={n:number;item:Item;before?:Item;candidate?:Item;status:string;errors:string[];warnings:string[];info:string[];conflicts:string[];diff:string[];excluded:boolean}
const keyOf=(i:Item,k:string)=>get(i,k).toUpperCase()
export const valueKey=(k:string,v:string)=>JSON.stringify([k,v])
export const fieldKey=(f:string,h:string,index:number)=>f==='custom'?'custom '+(index+1)+' '+h:f
export function mappedValues(row:string[],o:Options){
  const values:Values={},raw:Values={},columns:Values={}
  o.fields.forEach((f,j)=>{
    const value=row[j]?.trim()
    if(!value||!f||f==='skip')return
    const name=fieldKey(f,o.headers[j],j)
    const col=(j+1)+' '+o.headers[j]
    raw[col]=value
    columns[name]=[columns[name],col].filter(Boolean).join(', ')
    const mapped=o.settings.values[valueKey(name,value)]??defaultValue(name,value)
    values[name]=multiple.includes(name)&&values[name]?values[name]+'\n'+mapped:mapped
    if(name==='priority')values.jiraPriority=value
  })
  return {values,raw,columns}
}
function normalize(v:Values,s:Settings,errors:string[],warnings:string[]){
  if(!v.title?.trim())errors.push('Title is required.')
  if(v.title?.length>500)errors.push('Title exceeds 500 characters.')
  if(v.key&&!/^[a-z][a-z0-9_]*-\d+$/i.test(v.key))warnings.push('Unusual Jira key.')
  if(v.priority&&!(priorities as readonly string[]).includes(v.priority)){
    warnings.push('Unknown priority. Original retained.');delete v.priority
  }
  if(v.status&&!/^(to do|open|in progress|resolved|closed|done|backlog|in review)$/i.test(v.status))warnings.push('Custom status retained as supplied.')
  if(v.moscow&&!groups.includes(v.moscow))errors.push('Map this MoSCoW value or skip its column.')
  for(const k of numeric)if(v[k]){
    const raw=v[k].replace(',','.').replace(k==='confidence'?/%$/:/^$/,'')
    let x=Number(raw)
    if(k==='confidence'&&s.confidence==='Fraction'&&!v[k].endsWith('%'))x=Number(raw+'e2')
    if(!/^\d*\.?\d+$/.test(raw)||!Number.isFinite(x)||x<0||
       k==='points'&&(x>999||Math.round(x*100)/100!==x)||k==='hours'&&(x>9999||Math.round(x*100)/100!==x)||
       k==='value'&&(!Number.isInteger(x)||x<1||x>100)||k==='confidence'&&x>100)
      errors.push('Invalid '+names[k]+'. Check the range and units.')
    else v[k]=String(x)
  }
  for(const k of ['created','updated','due','target'])if(v[k]){
    const iso=v[k].match(/^(\d{4}-\d\d-\d\d)/)
    if(!Number.isFinite(Date.parse(v[k]))||iso&&(!Number.isFinite(Date.parse(iso[1]))||new Date(iso[1]).toISOString().slice(0,10)!==iso[1]))errors.push('Invalid '+names[k]+'. Use YYYY-MM-DD.')
  }
  if(v.remaining||v.original){
    const u=(v.unit||s.unit).toLowerCase()
    const amount=v.remaining??v.original
    for(const a of [v.remaining,v.original])if(a&&!/^\d+([.,]\d+)?([dhmsw](\s*\d+[dhmsw])*)?$/i.test(a))errors.push('Check the time estimate.')
    if(u)v.unit=u
    const factor:Record<string,number>={seconds:1/3600,hours:1,days:8}
    const h=Number(amount.replace(',','.'))*factor[u]
    if(!Number.isFinite(h)||h>9999||Math.round(h*100)/100!==h)warnings.push('Time estimate preserved as text. Check the unit and precision.')
    else if(v.hours!==undefined&&+v.hours!==h)errors.push('Conflicting estimates in hours.')
    else v.hours=String(h)
  }
  if(v.effort&&!v.effortUnit){
    if(s.values.effortUnit)v.effortUnit=s.values.effortUnit
    else warnings.push('Effort unit unknown. Confirm person-months to use RICE.')
  }
}
function criterionParts(source:string){
  const parts=source.match(/^Given\s+([\s\S]+?)\s+When\s+([\s\S]+?)\s+Then\s+([\s\S]+)$/i)
  return {given:parts?.[1]??'',when:parts?.[2]??'',then:parts?.[3]??source}
}
function attachCriteria(i:Item,old:string,source:string){
  const spec=i.spec??blankRequirements()
  const previous=criterionParts(old)
  const existing=spec.criteria.filter(c=>c.id!=='import-'+i.id||c.verified||c.then!==previous.then||c.given!==previous.given||c.when!==previous.when)
  const entry={id:'import-'+i.id,...criterionParts(source),verified:false}
  return {...i,spec:{...spec,criteria:[...existing.map(c=>c.id===entry.id?{...c,id:c.id+'-'+crypto.randomUUID()}:c),entry]}}
}
export function plan(data:Workspace,o:Options){
  const {settings:s,choices}=o
  if(!o.fields.includes('title')||conflicts(o.fields).some(Boolean))throw Error('Resolve field conflicts and map Title.')
  const pool=data.items.filter(i=>i.origin?.instance===s.instance&&i.origin?.system===s.system)
  const ids=['issueId','key','external']
  const indexes=ids.map(k=>{
    const index=new Map<string,Item|null>()
    for(const i of pool)if(get(i,k)){
      const key=keyOf(i,k)
      index.set(key,index.has(key)?null:i)
    }
    return index
  })
  const seen=new Set<string>(),used=new Set(data.items.map(i=>itemKey(i,data.prefix).toUpperCase()))
  const titles=new Set(data.items.map(i=>i.title.trim().toLowerCase()))
  const unkeyed=new Map<string,Item[]>()
  for(const item of pool)if(ids.every(k=>!get(item,k))){
    const title=item.title.trim().toLowerCase()
    unkeyed.set(title,[...unkeyed.get(title)??[],item])
  }
  let next=data.nextId
  const rows=o.rows.map((row,n):Result=>{
    const {values:v,raw,columns}=mappedValues(row,o)
    const errors:string[]=[],warnings:string[]=[],info:string[]=[],diff:string[]=[],local:string[]=[]
    const decision=choices[n]
    let excluded=decision==='skip'||['status','type'].some(k=>s.ignore.includes(valueKey(k,v[k])))
    if(!Object.keys(raw).length){excluded=true;info.push('Empty record.')}
    normalize(v,s,errors,warnings)
    const lookups=ids.map((k,j)=>indexes[j].get(v[k]?.toUpperCase()))
    if(lookups.includes(null))errors.push('Duplicate source identifier in this project. Check the original records before updating.')
    const matches=lookups.filter((i):i is Item=>!!i)
    const similar=unkeyed.get(v.title?.toLowerCase())
    const candidate=ids.every(k=>!v[k])&&similar?.length===1?similar[0]:undefined
    const before:Item|undefined=matches[0]??(decision==='link'?candidate:undefined)
    if(new Set(matches).size>1||before&&v.issueId&&get(before,'issueId')&&v.issueId!==get(before,'issueId'))errors.push('Conflicting source identities.')
    if(!before&&o.strategy==='Update existing only'||before&&o.strategy==='Add new only')excluded=true
    if(!excluded){
      for(const k of ids)if(v[k]){
        const token=k+v[k].toUpperCase()
        if(seen.has(token))errors.push('Duplicate '+names[k]+' in this file.')
        seen.add(token)
      }
      if(before){
        if(seen.has('id:'+before.id))errors.push('Duplicate match to the same item.')
        seen.add('id:'+before.id)
      }
    }
    const uncertain=(!before&&titles.has(v.title?.toLowerCase()))||!!before&&!s.instance.trim()
    if(!excluded&&v.title)titles.add(v.title.toLowerCase())
    if(uncertain)warnings.push('Possible duplicate or missing source identifier. Confirm the match.')
    if(uncertain&&!s.instance.trim()&&!o.confirmed&&before&&decision!=='link')errors.push('Confirm source identity or specify an instance.')
    if((o.strategy==='Review individually'||uncertain&&!before)&&!decision)errors.push('Review and accept this row or exclude it.')
    if(!before&&ids.every(k=>!v[k]))info.push('No external ID. Future matches require review.')
    while(used.has(itemKey({id:next},data.prefix)))next++
    let item:Item=before??{id:next++,title:'',priority:'Unassigned',info:{}}
    const base=before?.origin?.baseline??{}
    const baseline={...base}
    for(const [k,value] of Object.entries(v)){
      const current=get(item,k)
      if(before&&current!==value&&current!==(base[k]??'')&&!(k==='priority'&&current==='Unassigned'&&base[k]===undefined)){
        if(value===base[k]){info.push('Kept local '+(names[k]??k));continue}
        local.push(k)
        const resolution=choices[n+':'+k]??choices.all
        if(!resolution)errors.push('Resolve local changes to '+(names[k]??k))
        if(resolution!=='source'){baseline[k]=value;continue}
      }
      baseline[k]=value
      if(value!==current){
        diff.push(k)
        item=put(item,k,value)
        if(k==='criteria')item=attachCriteria(item,current,value)
      }
    }
    if(v.key&&(!before||before.customKey===get(before,'key'))&&/^[A-Z0-9][A-Z0-9_-]{0,23}$/.test(v.key)&&!used.has(v.key))item={...item,customKey:v.key}
    used.add(itemKey(item,data.prefix))
    const changed=!before||!!diff.length||JSON.stringify(base)!==JSON.stringify(baseline)
    if(changed)item={...item,origin:{system:s.system,instance:s.instance,batch:o.batch,date:o.date,baseline,raw:{...before?.origin?.raw,...raw},columns:{...before?.origin?.columns,...columns}}}
    if(item.value===undefined||item.points===undefined)info.push('Complete missing prioritization inputs in PriorityLab.')
    if(excluded){errors.length=0;warnings.length=0}
    return {n,item,before,candidate,status:excluded?'Excluded':!before?'New':changed?'Updated':'Unchanged',errors,warnings,info,conflicts:local,diff,excluded}
  })
  const all=new Map(data.items.map(i=>[i.id,i]))
  for(const r of rows)if(!r.excluded)all.set(r.item.id,r.item)
  const graph=relationIndex([...all.values()])
  for(const r of rows)if(!r.excluded){
    for(const k of ['parent','epic','depends','blocks'])for(const ref of split(get(r.item,k)))if(!graph.resolve(r.item,ref))r.warnings.push('Unresolved '+names[k]+' '+ref)
  }
  return rows
}
function stamp(i:Item){
  const str=JSON.stringify(i)
  let a=5381,b=1
  for(let n=0;n<str.length;n++){a=Math.imul(a,33)^str.charCodeAt(n);b=Math.imul(b,31)+str.charCodeAt(n)|0}
  return [a,b,str.length].join('.')
}
export function applyImport(data:Workspace,rows:Result[],o:Options,name:string,template:string,templateId?:string):Workspace{
  if(!rows.length||rows.some(r=>r.errors.length))throw Error('Resolve all errors first.')
  const changes=rows.filter(r=>r.status==='New'||r.status==='Updated').map(r=>({
    ...r,item:{...r.item,origin:{...r.item.origin!,date:o.date}}
  }))
  const added=changes.filter(r=>!r.before).length
  const projects=[...new Set(rows.filter(r=>!r.excluded).map(({item})=>get(item,'project')||get(item,'key').match(/^(.+)-\d+$/)?.[1]).filter((v):v is string=>!!v))]
  const batch:Batch={projects,id:o.batch,date:o.date,name,instance:o.settings.instance,system:o.settings.system,strategy:o.strategy,template,
    added,updated:changes.length-added,skipped:rows.length-changes.length,errors:0,warnings:rows.reduce((n,r)=>n+r.warnings.length,0),
    changes:changes.map(r=>({id:r.item.id,before:r.before,after:stamp(r.item)}))}
  const byId=new Map(changes.map(r=>[r.item.id,r.item]))
  return {...data,templates:data.templates?.map(t=>t.id===templateId?{...t,lastUsed:o.date}:t),items:[...changes.filter(r=>!r.before).map(r=>r.item),...data.items.map(i=>byId.get(i.id)??i)],
    nextId:Math.max(data.nextId,...changes.map(r=>r.item.id+1)),batches:[batch,...data.batches??[]]}
}
export function undoImport(data:Workspace,b:Batch,keepEdited=false):Workspace{
  if(b.undone)throw Error('Already undone.')
  const items=new Map(data.items.map(i=>[i.id,i]))
  const scoped=new Set(data.scenarios.flatMap(s=>s.scope))
  let retained=0
  for(const delta of b.changes){
    const current=items.get(delta.id)
    if(!current||stamp(current)!==delta.after||!delta.before&&scoped.has(delta.id)){
      if(!keepEdited)throw Error('Some items were edited, removed or added to a release. Undo only unchanged items?')
      retained++
      continue
    }
    if(delta.before)items.set(delta.id,delta.before)
    else items.delete(delta.id)
  }
  return {...data,items:[...items.values()],batches:data.batches?.map(h=>h.id===b.id?{...h,undone:true,retained,changes:[]}:h)}
}
