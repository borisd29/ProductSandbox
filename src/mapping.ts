import { names, multiple, type Template,type Settings } from './schema.ts'
import type {Grid} from './files.ts'

export const blankSettings=():Settings=>({system:'Spreadsheet',instance:'',unit:'',confidence:'Percent',values:{},ignore:[],encoding:'',delimiter:'',header:0,sheet:''})
const aliases:Record<string,string[]>={
  title:['summary','feature name','заглавие','name','work item'],key:['issue key','key','work item key','ключ'],
  issueId:['issue id','work item id'],external:['id'],project:['source project key'],type:['type','item type','тип','work type'],
  priority:['приоритет','jira priority'],status:['статус','state'],assignee:['отговорник','owner'],description:['описание','details'],
  value:['бизнес стойност','value'],criteria:['критерии за приемане','acceptance criterion','acceptance tests'],
  components:['component s','component'],versions:['fix version s','fix version'],sprint:['sprints','sprint history'],
  parent:['parent','parent key','parent id'],epic:['epic','epic link','epic key'],points:['story point estimate','story point','points','storypoints'],
  depends:['blocked by','depends on','dependencies','inward issue link blocks'],blocks:['outward issue link blocks'],
  links:['issue link','linked issues'],moscow:['moscow category'],impact:['rice impact'],confidence:['rice confidence','confidence %'],
  ease:['ice ease'],risk:['risk reduction opportunity enablement'],effort:['effort person months','person months','rice effort'],
  hours:['hours','effort hours'],due:['due'],created:['created date'],updated:['updated date']
}
export const norm=(s:string)=>s.toLowerCase().trim().replace(/[^\p{L}\d]+/gu,' ').trim().replace(/^custom\s*field\s*(?:\d+\s+)?(?=\D)/,'').trim()
const fields=Object.entries(names).flatMap(([k,v])=>[v,...(aliases[k]??[])].map(h=>[k,norm(h)]))
export function fingerprint(headers:string[]){
  const seen=new Map<string,number>()
  return headers.map(h=>{
    const label=norm(h),n=seen.get(label)??0
    seen.set(label,n+1)
    return label+'#'+n
  })
}
export function templateMatch(headers:string[],all:Template[],s:Settings){
  const keys=fingerprint(headers)
  return all.filter(t=>t.settings.system===s.system&&t.settings.instance===s.instance)
    .map(t=>({t,score:keys.filter(k=>t.headers.includes(k)).length/Math.max(1,keys.length,t.headers.length)}))
    .sort((a,b)=>b.score-a.score)[0]
}
function distance(a:string,b:string){
  let d=Array.from({length:b.length+1},(_,i)=>i)
  for(const x of a){
    const row=[d[0]+1]
    for(let i=0;i<b.length;i++)row.push(Math.min(row[i]+1,d[i+1]+1,d[i]+Number(x!==b[i])))
    d=row
  }
  return d[b.length]
}
export function sampleType(a:string[]){
  if(!a.length)return 'Empty'
  for(const [type,pattern] of Object.entries({
    'Issue key':/^[a-z][a-z0-9_]+-\d+$/i,Percentage:/^\d+([.,]\d+)?%$/,Number:/^-?\d+([.,]\d+)?$/,
    Date:/^\d+[-/.]\w+[-/.]\d+/,Priority:/^(highest|high|medium|low|lowest|critical)$/i,
    Status:/^(to do|open|in progress|resolved|done|closed)$/i,'Issue type':/^(epic|bug|story|task|sub-task)$/i,
    User:/^[^\s]+@|^[a-f0-9]{24}$/i,Release:/^(release|v\d+\.)/i,Description:/^[\s\S]{90}/
  }))if(a.every(v=>pattern.test(v)))return type
  return 'Text'
}
export function suggest(headers:string[],rows:Grid,template?:Template){
  const ids=fingerprint(headers)
  return headers.map((header,i)=>{
    const sample=rows.slice(0,100).map(row=>row[i]?.trim()).filter(Boolean).slice(0,4)
    const type=sampleType(sample)
    const h=norm(header).slice(0,120)
    const result=(field:string,level:string,reason:string,alternatives:string[]=[])=>({field,level,reason,type,sample,alternatives})
    const t=template?.headers.indexOf(ids[i])??-1
    if(t>=0)return result(template!.fields[t],'High','Matches a confirmed template.')
    if(/^custom\s*field\s*\d+$/i.test(h))return result('','Unmapped','Numeric custom field IDs depend on the Jira instance.')
    const exact=fields.find(([,alias])=>alias===h)
    if(exact)return result(exact[0],'High',/^custom/i.test(header)?'Recognized Jira custom field name.':'Exact field or known alias.')
    if(/issue link/.test(h))return result('links','High','Keep as a link without assuming dependency direction.')
    const tokens=h.split(' ')
    const matches=fields.filter(([,alias])=>h.length>=4&&(
      Math.abs(h.length-alias.length)<=2&&distance(h,alias)<=Math.max(1,Math.floor(alias.length/7))||
      alias.split(' ').length>1&&alias.split(' ').every(w=>tokens.includes(w))))
    const options=[...new Set(matches.map(m=>m[0]))]
    if(options.length)return result(options[0],options.length===1?'Medium':'Low','Similar field name. Check the sample before accepting.',options.slice(1))
    const guess:Record<string,string>={'Issue key':'key',Percentage:'confidence',Priority:'priority',Status:'status','Issue type':'type',User:'assignee',Description:'description',Release:'release'}
    if(guess[type])return result(guess[type],'Low','Based on examples only. Confirm or skip.')
    return result('','Unmapped','No reliable match. Skip or keep as a custom field.')
  })
}
export function conflicts(fields:string[]){
  return fields.map(f=>!!f&&!['skip','custom',...multiple].includes(f)&&fields.filter(k=>k===f).length>1)
}
export const defaultValue=(k:string,v:string)=>{
  if(Object.hasOwn(Object.prototype,v.toLowerCase().split(' ')[0]))return v
  if(k==='priority')return ({highest:'Critical',lowest:'Very Low',high:'High',low:'Low',medium:'Medium',critical:'Critical','very low':'Very Low'} as Record<string,string>)[v.toLowerCase()]??v
  if(k==='moscow')return ({must:'Must Have',should:'Should Have',could:'Could Have',wont:"Won't Have This Time"} as Record<string,string>)[v.toLowerCase().split(' ')[0]]??v
  return v
}
