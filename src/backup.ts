import {validWorkspace,type Workspace} from './model.ts'
import {names,type Values} from './schema.ts'
import {methods,scale,validModel} from './scoring.ts'
import {categoryIds,steps} from './requirements.ts'

const text = (value:unknown) => typeof value === 'string'
const strings = (value:unknown) => Array.isArray(value) && value.every(text)
const fields = (value:Values) => !!value && typeof value==='object' &&
  !Array.isArray(value) && Object.values(value).every(text)

// Validate nested data before replacing a stored project or rendering its fields.
export function checked(value:Workspace){
  if(!validWorkspace(value))throw Error('Invalid workspace. Check IDs, release selections, values and estimates.')
  for(const item of value.items){
    const {spec,origin,info,reviewLater}=item
    if(spec!==undefined && (!spec?.story||!text(spec.story.role)||!text(spec.story.goal)||!text(spec.story.benefit)||
      !Array.isArray(spec.criteria)||!spec.criteria.every(c=>typeof c.verified==='boolean'&&steps.every(k=>text(c[k])))||
      !spec.coverage||typeof spec.coverage!=='object'||Array.isArray(spec.coverage)||!categoryIds.every(k=>{
        const entry=spec.coverage[k]
        return entry===undefined||entry.status==='covered'||entry.status==='missing'||
          entry.status==='excluded'&&(entry.reason===undefined||text(entry.reason))
      })))throw Error('Invalid requirements.')
    if(origin&&(![origin.system,origin.instance,origin.date,origin.batch].every(text)||
      ![origin.baseline,origin.columns,origin.raw].every(fields)))throw Error('Missing import details.')
    if(info!==undefined&&!fields(info)||reviewLater!==undefined&&!strings(reviewLater))throw Error('Invalid item details.')
  }
  if(value.templates!==undefined&&(!Array.isArray(value.templates)||!value.templates.every(t=>
    [t.id,t.name,t.settings.system,t.settings.instance].every(text)&&strings(t.headers)&&strings(t.fields)&&
    t.headers.length===t.fields.length&&t.fields.every(k=>Object.hasOwn(names,k)||k==='skip'||k==='custom')&&
    fields(t.settings.values)&&strings(t.settings.ignore))))throw Error('Invalid mapping template.')
  if(value.batches!==undefined&&(!Array.isArray(value.batches)||!value.batches.every(b=>
    [b.name,b.system,b.instance,b.date,b.id,b.strategy,b.template].every(text)&&
    [b.added,b.updated,b.skipped,b.errors,b.warnings].every(n=>Number.isSafeInteger(n)&&n>=0)&&
    Array.isArray(b.changes)&&b.changes.every(c=>Number.isSafeInteger(c.id)&&text(c.after)&&(!c.before||c.before.id===c.id))&&
    (b.projects===undefined||strings(b.projects)))))throw Error('Invalid import history.')
  const p=value.preferences
  if(p&&((p.framework!==undefined&&!methods.includes(p.framework))||!text(p.period)||!text(p.wsjfScale)||
    !scale(p).every(x=>Number.isFinite(x)&&x>0)||![p.iceMax,p.valueCut,p.effortCut,p.mustLimit].every(Number.isFinite)||
    !Array.isArray(p.models)||!p.models.every(m=>text(m.id)&&text(m.name)&&Array.isArray(m.criteria)&&
      m.criteria.every(c=>text(c.name)&&text(c.id)&&!Object.hasOwn(Object.prototype,c.id)&&
        [c.min,c.max,c.weight].every(Number.isFinite)&&typeof c.cost==='boolean'))||
    !p.models.some(m=>m.id===p.model&&validModel(m))))throw Error('Invalid scoring settings.')
  return value
}
export function fromBackup(raw:string){
  const payload=JSON.parse(raw)
  if(payload.version!==1||!payload.workspace)throw Error('Unknown backup version.')
  return checked(payload.workspace)
}
