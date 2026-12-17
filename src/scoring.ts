import {estimate,summarize,type Item,type Scenario} from './model.ts'
import {get,groups,names,put,scopeChecks,relationIndex,type Model,type Preferences} from './schema.ts'

export const methods=['RICE','ICE','WSJF','MoSCoW','Value vs Effort','Weighted'] as const
export type Method=typeof methods[number]
export const defaultModel:Model={id:'base',name:'Customer outcomes',criteria:[
  {id:'customer',name:'Customer value',description:'Benefit to customers',weight:60,min:1,max:10,cost:false},
  {id:'complexity',name:'Complexity',description:'Delivery complexity',weight:40,min:1,max:10,cost:true}
]}
export const defaults:Preferences={period:'Per quarter',ricePoints:false,wsjfPoints:false,iceMax:10,wsjfScale:'1,2,3,5,8,13,20',valueCut:60,effortCut:5,mustLimit:60,models:[defaultModel],model:'base'}
export const activeModel=(p:Preferences)=>p.models.find(m=>m.id===p.model)!
export const scale=(p:Preferences)=>p.wsjfScale.split(',').map(Number)
export function validModel(model:Model){
  return !!model.name.trim()&&!!model.criteria.length&&model.criteria.every(c=>c.name.trim()&&
    Number.isFinite(c.max-c.min)&&c.max>c.min&&Number.isFinite(c.weight)&&c.weight>=0)&&
    Math.abs(model.criteria.reduce((n,c)=>n+c.weight,0)-100)<0.00001
}
export function inputs(method:Method,p:Preferences){
  switch(method){
    case 'RICE':return ['reach','impact','confidence',p.ricePoints?'points':'effort']
    case 'ICE':return ['iceImpact','iceConfidence','ease']
    case 'WSJF':return ['wsValue','criticality','risk',p.wsjfPoints?'points':'size']
    case 'MoSCoW':return ['moscow']
    case 'Value vs Effort':return ['points','value']
    case 'Weighted':return activeModel(p).criteria.map(c=>c.id)
  }
}
export function label(k:string,p:Preferences){
  return activeModel(p).criteria.find(c=>c.id===k)?.name??({
    reach:'Reach ('+p.period+')',confidence:'Confidence (%)',effort:'Effort (person-months)',risk:'Risk reduction or opportunity'
  } as Record<string,string>)[k]??names[k]??k
}
export function options(k:string,p:Preferences){
  if(k==='impact')return ['3','2','1','0.5','0.25']
  if(k==='moscow')return groups
  if(['wsValue','criticality','risk','size'].includes(k))return scale(p).map(String)
}
export function invalid(k:string,v:string,p:Preferences){
  if(!v.trim())return 'Required'
  if(k==='size'&&!(Number(v)>0))return 'Use a positive job size'
  const choices=options(k,p)
  if(choices&&k!=='moscow'&&(!Number.isFinite(Number(v))||Number(v)<=0))return 'Use a positive number'
  if(choices)return choices.includes(v)?'':'Choose '+choices.join(', ')
  const x=Number(v)
  if(!Number.isFinite(x)||!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?$/i.test(v))return 'Enter a number'
  const criterion=activeModel(p).criteria.find(c=>c.id===k)
  if(criterion)return x<criterion.min||x>criterion.max?'Use '+criterion.min+' to '+criterion.max:''
  if(['ease','iceImpact','iceConfidence'].includes(k))return x<1||x>p.iceMax?'Use 1 to '+p.iceMax:''
  if(k==='confidence')return x<0||x>100?'Use 0–100%':''
  if(k==='value')return !Number.isInteger(x)||x<1||x>100?'Use whole numbers 1–100':''
  if(k==='points'&&(x>999||Math.round(x*100)/100!==x))return 'Use up to 999 with two decimal places'
  if(k==='reach')return x<0||!Number.isSafeInteger(x)?'Use a nonnegative whole number':''
  return x<=0?'Use a positive number':''
}
export function scoreInput(item:Item,k:string,v:string){
  const next=put(item,k,v)
  return k==='effort'?put(next,'effortUnit','Person-months'):next
}
export type Rating={item:Item;score?:number;category?:string;rank?:number;missing:string[];explain:string}
export const quadrants=['Quick Wins','Major Projects','Fill-ins','Reconsider']
const commitments: Record<string,string> = {
  'Must Have':'The release cannot go ahead without this item.',
  'Should Have':'Important for this release, but it can wait if necessary.',
  'Could Have':'Include this item if capacity remains after higher priorities.',
  "Won't Have This Time":'Leave this item out of this release. Reconsider it later.',
}
export function rate(item:Item,method:Method,p=defaults):Rating{
  if(method==='Weighted'&&!validModel(activeModel(p)))return {item,missing:['Weights'],explain:'Set valid ranges and weights totaling 100% in Settings.'}
  const keys=inputs(method,p)
  const values=keys.map(k=>get(item,k))
  const missing=keys.flatMap((k,j)=>{
    const error=invalid(k,values[j],p)
    return error?[label(k,p)+' — '+error]:[]
  })
  if(keys.includes('effort')&&get(item,'effort')&&get(item,'effortUnit')!=='Person-months')missing.push('Confirm effort in person-months')
  const result:Rating={item,missing,explain:missing.join(', ')}
  if(missing.length)return method==='MoSCoW'
    ? {...result,explain:'Choose a category to show how important this item is for the release.'}
    : result
  const [a,b,c,d]=values.map(Number)
  if(method==='RICE'&&!Number.isFinite(a*b*(c/100)/d))return {item,missing:['Effort'],explain:'Use a larger effort estimate. This score is too large to display.'}
  switch(method){
    case 'RICE':return {...result,score:a*b*(c/100)/d,explain:a+' × '+b+' × '+c+'% ÷ '+d}
    case 'ICE':return {...result,score:a*b*c,explain:a+' × '+b+' × '+c}
    case 'WSJF':{
      const score=(a+b+c)/d
      return Number.isFinite(score) ? {...result,score,explain:'('+a+' + '+b+' + '+c+') ÷ '+d}
        : {...result,missing:['Relative scale'],explain:'Use smaller values or a larger job size.'}
    }
    case 'MoSCoW':return {...result,category:values[0],explain:commitments[values[0]]}
    case 'Value vs Effort':return {...result,category:quadrants[(b>=p.valueCut?0:2)+(a<=p.effortCut?0:1)],explain:'Value '+b+' vs '+p.valueCut+', points '+a+' vs '+p.effortCut}
    case 'Weighted':{
      const terms=activeModel(p).criteria.map((criterion,n)=>{
        const x=+values[n],{min,max,cost,weight}=criterion
        const part=(cost?max-x:x-min)/(max-min)
        return {part:part*weight,text:criterion.name+' '+part.toFixed(3)+' × '+weight}
      })
      return {...result,score:terms.reduce((s,t)=>s+t.part,0),explain:terms.map(t=>t.text).join(' + ')}
    }
  }
}
export function ranked(items:Item[],method:Method,p=defaults){
  const rows=items.map(i=>rate(i,method,p))
  const order=(r:Rating)=>r.score!==undefined?-r.score:r.category?[...groups,...quadrants].indexOf(r.category):Infinity
  rows.sort((a,b)=>order(a)-order(b)||a.item.id-b.item.id)
  rows.forEach((r,j)=>{if(r.score!==undefined)r.rank=j&&r.score===rows[j-1].score?rows[j-1].rank:j+1})
  return rows
}
export function readiness(rows:Rating[]){
  const complete=rows.filter(r=>!r.missing.length).length
  return {complete,incomplete:rows.length-complete,percent:rows.length?Math.round(100*complete/rows.length):null}
}
export function release(items:Item[],scenario:Scenario,ids:number[],greedy:boolean,leavesOnly:boolean){
  const index=relationIndex(items)
  const {parents,needs,resolve}=index
  const scope=new Set(scenario.scope), warnings=new Set<string>()
  const initial=new Set(scenario.scope)
  const byId=new Map(items.map(i=>[i.id,i]))
  const candidateParents=parents.size?scopeChecks(items,[...scope,...ids],index).excluded:new Set<number>()
  const initialChecks=scopeChecks(items,scenario.scope,index)
  const existing=summarize(items,scenario,initialChecks)
  const alreadyIncluded=[...new Set(ids)].filter(id=>initial.has(id))
  const hasParentChoice=ids.some(id=>!initial.has(id)&&candidateParents.has(id))
  let remaining=existing.remaining
  let unknown=existing.missing.length
  const additions:number[]=[]
  const replaced=new Set<number>(initialChecks.excluded)
  const replacements:number[]=[]
  // Charge only the lowest selected descendants, including across intermediate levels.
  function accountForParents(item:Item){
    const queue=[item.id]
    for(const child of queue)for(const parent of initialChecks.ancestors.get(child)??[]){
      if(initialChecks.unresolvedParents.has(parent)||replaced.has(parent))continue
      queue.push(parent)
      replaced.add(parent)
      replacements.push(parent)
      if(scope.has(parent)){
        const cost=estimate(byId.get(parent)!,scenario.unit)
        if(cost===undefined)unknown--
        else remaining+=cost
      }
    }
  }
  if(greedy&&parents.size)for(const id of scope){
    const item=byId.get(id)
    if(item)accountForParents(item)
  }
  const skipped=new Set<number>()
  function add(id:number,stack:Set<number>):boolean{
    if(scope.has(id))return true
    const item=byId.get(id)
    if(!item||stack.has(id)){warnings.add('Missing or circular dependency.');return false}
    if(stack.size>500){warnings.add('Dependency chain too deep. Review it manually.');return false}
    if(leavesOnly&&(candidateParents.has(id)||replaced.has(id))){
      warnings.add(item.title+' omitted because child work was selected.');return false
    }
    const path=new Set(stack).add(id)
    for(const ref of needs.get(id)??[]){
      const dep=resolve(item,ref)
      if(greedy&&(!dep||!scope.has(dep.id)&&!add(dep.id,path))){
        warnings.add(item.title+' needs '+(ref||'an unidentified dependency'))
        return false
      }
    }
    if(greedy){
      if(parents.size)accountForParents(item)
      const amount=replaced.has(id)?0:estimate(item,scenario.unit)
      if(amount===undefined){warnings.add('Estimate needed — '+item.title);return false}
      remaining-=amount
    }
    scope.add(id)
    additions.push(id)
    return true
  }
  for(const id of ids){
    if(scope.has(id))continue
    const count=additions.length,priorParents=replacements.length,previous=remaining,priorUnknown=unknown
    const ok=add(id,new Set())
    if(!ok||greedy&&(unknown>0||remaining < -1e-8)){
      if(ok)warnings.add(unknown?'Estimate the items already in this release before checking what fits.':'Not enough capacity for '+byId.get(id)!.title+'.')
      for(const extra of additions.splice(count))scope.delete(extra)
      for(const parent of replacements.splice(priorParents))replaced.delete(parent)
      remaining=previous;unknown=priorUnknown;skipped.add(id)
    }
  }
  const plan={...scenario,scope:[...scope]}
  const checks=scopeChecks(items,plan.scope,index)
  const overlap=!!checks.excluded.size
  for(const id of checks.excluded)warnings.add('Child estimates replace the parent estimate for '+byId.get(id)!.title+'.')
  for(const warning of checks.conflicts)warnings.add(warning)
  const stats=summarize(items,plan,checks)
  if(!greedy)for(const item of stats.missing)warnings.add('Estimate needed — '+item.title)
  const added=plan.scope.filter(id=>!initial.has(id))
  return {plan,existing,stats,excluded:checks.excluded,warnings:[...warnings],skipped:[...skipped].filter(id=>!scope.has(id)),
    alreadyIncluded,added,hasParentChoice,overlap}
}
