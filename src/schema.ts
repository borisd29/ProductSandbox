import type { Item, Workspace } from './model.ts'

export type Values=Record<string,string>
export type Settings={
  system:string; instance:string; unit:string; confidence:string; values:Values
  ignore:string[]; encoding:string; delimiter:string; header:number; sheet:string
}
export type Template={lastUsed?:string;id:string; name:string; headers:string[]; fields:string[]; settings:Settings}
export type Origin={instance:string;system:string;batch:string;date:string;baseline:Values;raw:Values;columns:Values}
export type Batch={
  projects?:string[]; retained?:number
  id:string; date:string; name:string; system:string; instance:string; strategy:string; template:string
  added:number; updated:number; skipped:number; errors:number; warnings:number; undone?:boolean
  changes:{id:number; before?:Item; after:string}[]
}
export type Criterion={id:string;name:string;description:string;weight:number;min:number;max:number;cost:boolean}
export type Model={id:string;name:string;criteria:Criterion[]}
export type Preferences={
  framework?:'RICE'|'ICE'|'WSJF'|'MoSCoW'|'Value vs Effort'|'Weighted'
  period:string; ricePoints:boolean; wsjfPoints:boolean; iceMax:number; wsjfScale:string
  valueCut:number; effortCut:number; mustLimit:number; models:Model[]; model:string
}
export type Screen='Overview'|'Product Backlog'|'PriorityLab'|'ScopeShift'|'SpecProof'|'Smart Import'|'Import History'|'Mapping Templates'
export type Props={data:Workspace; change:(w:Workspace)=>void;commit:(w:Workspace)=>Promise<void>;go:(page:Screen,id?:number)=>void;edit:(i?:Item)=>void;draftChanged:(dirty:boolean)=>void}
export const uid=()=>crypto.randomUUID()
export const names:Values={
  title:'Title',key:'Jira issue key',issueId:'Jira issue ID',external:'External ID',project:'Project key',
  description:'Description',type:'Issue type',status:'Status',priority:'Priority',assignee:'Assignee',reporter:'Reporter',
  labels:'Labels',components:'Components',team:'Team',department:'Department',created:'Created',updated:'Updated',
  due:'Due date',resolution:'Resolution',parent:'Parent reference',epic:'Epic reference',links:'Issue links',
  depends:'Is blocked by',blocks:'Blocks',points:'Story points',hours:'Man-hours',remaining:'Remaining estimate',
  original:'Original estimate',unit:'Estimate unit',sprint:'Sprint',versions:'Fix versions',release:'Release',target:'Target date',
  value:'Business value',customer:'Customer value',reach:'Reach',impact:'Impact',confidence:'Confidence',
  effort:'Effort',ease:'Ease',iceImpact:'ICE impact',iceConfidence:'ICE confidence',wsValue:'WSJF business value',
  criticality:'Time criticality',risk:'Risk reduction',opportunity:'Opportunity enablement',size:'Job size',moscow:'MoSCoW',
  criteria:'Acceptance criteria',notes:'Notes'
}
export const multiple=['labels','components','sprint','versions','links','depends','blocks']
export const numeric=['points','hours','value','customer','reach','impact','confidence','effort','ease','iceImpact','iceConfidence','wsValue','criticality','risk','opportunity','size']
export const groups=['Must Have','Should Have','Could Have',"Won't Have This Time"]
export function get(i:Item,k:string):string{
  if(k==='title'||k==='priority'||k==='points'||k==='hours'||k==='value')return String(i[k]??'')
  return i.info?.[k]??''
}
export function put(i:Item,k:string,v:string):Item{
  if(k==='title')return {...i,title:v}
  if(k==='priority')return {...i,priority:v as Item['priority']}
  if(k==='points'||k==='hours'||k==='value')return {...i,[k]:v===''?undefined:Number(v)}
  return {...i,info:{...i.info,[k]:v}}
}
export const split=(s:string)=>s.split(/[,;\n]+/).map(x=>x.trim()).filter(Boolean)
export function relationIndex(items:Item[]){
  const refs=new Map<string,Item|undefined>()
  const key=(i:Item,r:string)=>JSON.stringify([i.origin?.system,i.origin?.instance,r.toUpperCase()])
  for(const i of items)for(const r of ['key','issueId','external'])if(get(i,r)){
    const ref=key(i,get(i,r))
    refs.set(ref,!refs.has(ref)||refs.get(ref)===i?i:undefined)
  }
  const resolve=(i:Item,r:string)=>refs.get(key(i,r))
  const parents=new Map<number,Item[]>(), needs=new Map<number,string[]>()
  for(const i of items){
    for(const k of ['parent','epic']){
      const p=resolve(i,get(i,k))
      if(p){
        const children=parents.get(p.id)??[]
        if(children.at(-1)!==i)children.push(i)
        parents.set(p.id,children)
      }
    }
    needs.set(i.id,split(get(i,'depends')))
  }
  for(const i of items)for(const r of split(get(i,'blocks'))){
    const target=resolve(i,r)
    if(target)needs.get(target.id)?.push(get(i,'key')||get(i,'issueId')||get(i,'external'))
  }
  return {resolve,parents,needs}
}

// Resolve chains without recursion. Keep ambiguous hierarchy cycles visible for manual review.
export function scopeChecks(items:Item[],scope:number[],index=relationIndex(items)){
  const {resolve,parents,needs}=index
  const selected=new Set(scope),excluded=new Set<number>()
  const pending=new Map<number,number>(),ancestors=new Map<number,number[]>()
  const queue:number[]=[],descendant=new Set<number>()
  for(const item of items){
    const children=parents.get(item.id)??[]
    if(!children.length)queue.push(item.id)
    else pending.set(item.id,children.length)
    for(const child of children)ancestors.set(child.id,[...(ancestors.get(child.id)??[]),item.id])
  }
  for(const child of queue){
    if(descendant.has(child)&&selected.has(child))excluded.add(child)
    for(const id of ancestors.get(child)??[]){
      if(descendant.has(child)||selected.has(child))descendant.add(id)
      const count=pending.get(id)!-1
      if(count)pending.set(id,count)
      else {pending.delete(id);queue.push(id)}
    }
  }
  const conflicts:string[]=[],blocked=new Map<number,number[]>(),incoming=new Map<number,number>()
  const ready:number[]=[],names=new Map<number,string>()
  for(const item of items){
    if(!selected.has(item.id))continue
    const name=(get(item,'key')||'#'+item.id)+' '+item.title
    names.set(item.id,name)
    for(const field of ['parent','epic']){
      const ref=get(item,field)
      if(ref&&!resolve(item,ref))conflicts.push(name+' has a missing or ambiguous '+field+' reference ('+ref+').')
    }
    if(pending.has(item.id))conflicts.push(name+' has a circular parent relationship. Check the hierarchy.')
    let count=0
    for(const ref of new Set(needs.get(item.id))){
      const dep=resolve(item,ref)
      if(!dep||!selected.has(dep.id)){
        conflicts.push(name+' needs '+(ref||'an unidentified item')+(dep?' outside this release.':' (missing or ambiguous reference).'))
        continue
      }
      const dependents=blocked.get(dep.id)??[]
      dependents.push(item.id);blocked.set(dep.id,dependents);count++
    }
    if(count)incoming.set(item.id,count)
    else ready.push(item.id)
  }
  for(const id of ready)for(const child of blocked.get(id)??[]){
    const left=incoming.get(child)!-1
    if(left)incoming.set(child,left)
    else {incoming.delete(child);ready.push(child)}
  }
  for(const id of incoming.keys())conflicts.push(names.get(id)+' is blocked by a circular dependency.')
  return {excluded,conflicts,ancestors,unresolvedParents:pending}
}
