import type { Item, Workspace } from './model.ts'

export type Values=Record<string,string>
export type Settings={
  system:string; instance:string; unit:string; confidence:string; values:Values
  ignore:string[]; encoding:string; delimiter:string; header:number; sheet:string
}
export type Template={id:string; name:string; headers:string[]; fields:string[]; settings:Settings}
export type Origin={instance:string;system:string;batch:string;date:string;baseline:Values;raw:Values;columns:Values}
export type Batch={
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
  const refs=new Map<string,Item>()
  const key=(i:Item,r:string)=>JSON.stringify([i.origin?.system,i.origin?.instance,r.toUpperCase()])
  for(const i of items)for(const r of ['key','issueId','external'])if(get(i,r))refs.set(key(i,get(i,r)),i)
  const resolve=(i:Item,r:string)=>refs.get(key(i,r))
  const parents=new Map<number,Item[]>(), needs=new Map<number,string[]>()
  for(const i of items){
    for(const k of ['parent','epic']){
      const p=resolve(i,get(i,k))
      if(p)parents.set(p.id,[...new Set([...(parents.get(p.id)??[]),i])])
    }
    needs.set(i.id,split(get(i,'depends')))
  }
  for(const i of items)for(const r of split(get(i,'blocks'))){
    const target=resolve(i,r)
    if(target)needs.get(target.id)?.push(get(i,'key')||get(i,'issueId')||get(i,'external'))
  }
  return {resolve,parents,needs}
}
