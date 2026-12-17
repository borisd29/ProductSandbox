import {useState} from 'react'
import {Dialog} from './Dialog'
import {capacityStatus,estimate,formatEffort,itemKey,summarize,backlogValue,valueShare,type Workspace} from './model'
import {groups,uid,type Preferences,type Props,type Model} from './schema'
import {activeModel,quadrants,release,scale,validModel,type Method,type Rating} from './scoring'

export const guides:Record<Method,string[]>={
  RICE:['Compare reach and customer outcomes per unit of effort. Avoid comparing different time periods.','Reach × Impact × Confidence ÷ Effort. 1,000 people × 2 × 80% ÷ 4 person-months = 400. Higher means more expected impact per unit.','Count people reached in the selected period. Impact ranges from 0.25 minimal, 0.5 low, 1 medium, 2 high to 3 massive. Confidence is the evidence behind the estimate.'],
  ICE:['Sort experiments quickly when reach is unknown. Subjective ratings need team agreement.','Impact × Confidence × Ease. 8 × 7 × 5 = 280. Higher scores favor promising, easier experiments.','Rate expected benefit, evidence and ease separately from 1 to the configured maximum. ICE has its own scales.'],
  WSJF:['Sequence work when delay is expensive. Avoid mixing financial values with relative scores.','(Business value + Time criticality + Risk reduction or opportunity) ÷ Job size. (8 + 5 + 3) ÷ 2 = 8. Higher means more delay cost avoided per unit of size.','Use relative values for benefit, urgency, risk or opportunity as one factor, and size. WSJF business value is separate from the 1–100 backlog rating.'],
  MoSCoW:['Agree release commitments. Use another approach if you need a numeric ranking.','Choose a category directly. A required sign-in fix can be Must Have. No numeric score is assigned.','Must Have is essential, Should Have is important, Could Have is optional and Won’t Have This Time is deferred.'],
  'Value vs Effort':['Find high-value, low-effort work. Check estimates before comparing teams.','Value at or above the cutoff is high. Effort at or below the cutoff is low. With cutoffs 60 and 5, a value of 80 at 3 story points is a Quick Win.','X shows story points and Y shows the business value rating from 1 to 100. Review large projects separately.'],
  Weighted:['Use your own objectives when standard factors miss important trade-offs. Poorly defined weights can skew decisions.','Benefit = (value − minimum) ÷ range. Cost = (maximum − value) ÷ range. Multiply each by its weight and add. 0.8 × 60 + 0.5 × 40 = 68 out of 100.','Higher scores match the selected goals better. Weights must total 100%.']
}
export function Configure({method,p,save,close}:{method:Method;p:Preferences;save:(v:Preferences)=>void;close:()=>void}){
  const [v,set]=useState(p)
  const model=activeModel(v)
  const patch=(x:Partial<Preferences>)=>set({...v,...x})
  const update=(x:Partial<Model>)=>patch({models:v.models.map(m=>m.id===v.model?{...m,...x}:m)})
  function number(k:'valueCut'|'effortCut'|'iceMax'|'mustLimit',title:string,max=100){
    return <label>{title}<input autoComplete="off" type="number" min={k==='mustLimit'?0:k==='iceMax'?2:1} max={max} required value={v[k]} onChange={e=>patch({[k]:+e.target.value})}/></label>
  }
  return <Dialog wide title={method+' settings'} close={close}><form autoComplete="off" onSubmit={e=>{e.preventDefault();save(v);close()}}>
    {method==='RICE'&&<>
      <label>Reach period<input autoComplete="off" required value={v.period} onChange={e=>patch({period:e.target.value})}/></label>
      <label><input type="checkbox" checked={v.ricePoints} onChange={e=>patch({ricePoints:e.target.checked})}/> Use story points instead of person-months (adapted RICE)</label>
      <p>Changing the period changes the label only. Check that the reach counts match the new period.</p></>}
    {method==='ICE'&&number('iceMax','Maximum rating for all three factors (minimum 1)')}
    {method==='WSJF'&&<><label>Relative scale, separated by commas<input autoComplete="off" required value={v.wsjfScale} onChange={e=>patch({wsjfScale:e.target.value})}/></label>
      <label><input type="checkbox" checked={v.wsjfPoints} onChange={e=>patch({wsjfPoints:e.target.checked})}/> Use existing story points as job size</label></>}
    {method==='MoSCoW'&&number('mustLimit','Warn when Must Have exceeds this percentage of capacity')}
    {method==='Value vs Effort'&&<>{number('valueCut','High value starts at')}{number('effortCut','Low effort up to (story points)',999)}</>}
    {method==='Weighted'&&<>
      <label>Scoring template<select value={v.model} onChange={e=>patch({model:e.target.value})}>{v.models.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
      <button type="button" onClick={()=>{const m={id:uid(),name:'New scoring model',criteria:[]};patch({model:m.id,models:[...v.models,m]})}}>New template</button>
      <label>Template name<input autoComplete="off" required value={model.name} onChange={e=>update({name:e.target.value})}/></label>
      {model.criteria.map((c,i)=>{
        const change=(x:Partial<typeof c>)=>update({criteria:model.criteria.map((a,j)=>j===i?{...c,...x}:a)})
        return <div key={c.id} className="box">
          <label>Criterion<input autoComplete="off" required value={c.name} onChange={e=>change({name:e.target.value})}/></label>
          <label>Description<input autoComplete="off" value={c.description} onChange={e=>change({description:e.target.value})}/></label>
          <div className="grid grid-cols-3 gap-2">{(['weight','min','max'] as const).map(k=><label key={k}>{k==='weight'?'Weight (%)':k==='min'?'Minimum':'Maximum'}<input autoComplete="off" type="number" step="any" required value={c[k]} onChange={e=>change({[k]:+e.target.value})}/></label>)}</div>
          <label><input type="checkbox" checked={c.cost} onChange={e=>change({cost:e.target.checked})}/> Cost (lower is better)</label>
          <button type="button" className="remove" onClick={()=>update({criteria:model.criteria.filter(a=>a!==c)})}>Remove criterion</button>
        </div>
      })}
      <button type="button" onClick={()=>update({criteria:[...model.criteria,{id:uid(),name:'',description:'',min:0,max:10,cost:false,weight:0}]})}>Add criterion</button>
      <p>Weight total {model.criteria.reduce((n,c)=>n+c.weight,0)}%. Use nonnegative weights totaling 100% and a maximum above each minimum.</p>
    </>}
    <footer><button type="button" onClick={close}>Cancel</button><button className="primary" disabled={!validModel(model)||!scale(v).every(x=>Number.isFinite(x)&&x>0)}>Save settings</button></footer>
  </form></Dialog>
}
export function Charts({rows,p,data,method,selected,toggle,assign}:{rows:Rating[];p:Preferences;data:Workspace;method:Method;selected:number[];toggle:(id:number)=>void;assign:(id:number,v:string)=>void}){
  const plan=data.scenarios[data.active]
  if(method!=='MoSCoW'&&method!=='Value vs Effort')return null
  const picked=new Set(selected)
  const valid=rows.filter(r=>!r.missing.length)
  if(method==='MoSCoW')return <section><h2>Commitments against {plan.name}</h2><p>Distribution of filtered items compared with the full capacity of this release. Drag a work item into a category or use the scoring table.</p>
    <div className="lab-grid">{groups.map(g=>{
      const list=valid.filter(r=>r.category===g).map(r=>r.item)
      const stats=summarize(data.items,{...plan,scope:list.map(i=>i.id)})
      return <div key={g} className="box" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const id=+e.dataTransfer.getData('item');if(rows.some(r=>r.item.id===id))assign(id,g)}}>
        <strong>{g} ({list.length})</strong><progress aria-label={g+" capacity used"} value={Math.min(100,stats.percent)} max={100}/><small>{formatEffort(stats.effort,plan.unit)} / {stats.percent.toFixed(1)}% of capacity. {stats.missing.length} estimates missing.</small>
        {g===groups[0]&&stats.percent>p.mustLimit&&<p className="caution">Above the {p.mustLimit}% Must Have limit.</p>}
        {list.length>100&&<small>Showing the first 100. Filter the table to narrow the list.</small>}
        <div className="bucket">{list.slice(0,100).map(i=><button key={i.id} draggable onDragStart={e=>e.dataTransfer.setData('item',String(i.id))} aria-pressed={picked.has(i.id)} onClick={()=>toggle(i.id)}>{i.title}</button>)}</div>
      </div>
    })}</div></section>
  if(valid.length>500)return <section><h2>Value vs Effort</h2><p>Filter to 500 scored items or fewer to see the matrix. Categories for all items are available in the table.</p></section>
  const max=Math.max(p.effortCut*1.5,...valid.map(r=>r.item.points!))
  const x=p.effortCut/max*100,y=100-p.valueCut
  return <section><h2>Value vs Effort</h2><p>Business value increases upward. Select a point to highlight its work item in the table.</p>
    <div className="matrix" style={{gridTemplateColumns:x+'% 1fr',gridTemplateRows:y+'% 1fr'}}>
      {quadrants.map(q=><div key={q}>{q}</div>)}
      {valid.map(({item})=><button key={item.id} title={item.title+' / '+item.points+' story points / Value '+item.value}
        aria-label={'Select '+item.title} aria-pressed={picked.has(item.id)} onClick={()=>toggle(item.id)}
        style={{left:item.points!/max*100+'%',bottom:item.value+'%'}}/>)}
    </div><small>Effort increases to the right from 0 to {max} story points. Cutoffs — {p.effortCut} story points and {p.valueCut} value.</small>
    <details><summary>Excluded items ({rows.length-valid.length}, up to 100 shown)</summary>{rows.filter(r=>r.missing.length).slice(0,100).map(r=><p key={r.item.id}>{r.item.title} — {r.missing.join(', ')}</p>)}</details>
  </section>
}
export function ReleaseDialog({data,change,go,ids,close}:Props&{ids:number[];close:()=>void}){
  const [index,set]=useState(data.active),[smart,suggest]=useState(false),[leaves,check]=useState(true)
  const target=data.scenarios[index]
  const {plan,existing,stats,excluded,warnings,skipped,added,alreadyIncluded,hasParentChoice}=release(data.items,target,ids,smart,leaves)
  const requested=new Set(ids)
  const allIncluded=alreadyIncluded.length===requested.size
  const canAdd=added.length>0&&(!smart||(!stats.overloaded&&!stats.missing.length))
  const byId=new Map(data.items.map(item=>[item.id,item]))
  const total=backlogValue(data.items)
  function list(keys:number[]){
    return <ul className="release-list">{keys.map(id=>{
      const item=byId.get(id)
      if(!item)return null
      const amount=estimate(item,plan.unit)
      return <li key={id}><span><strong>{itemKey(item,data.prefix)}</strong> {item.title}
        {!requested.has(id)&&<small>Required by another item</small>}</span>
        <span>{excluded.has(id)?'Children counted':amount===undefined?'Estimate needed':formatEffort(amount,plan.unit)}</span></li>
    })}</ul>
  }
  return <Dialog title="Send to ScopeShift" close={close} wide><div className="lab release-preview">
    <div>
      <label htmlFor="release-target">Release scenario</label>
      <select id="release-target" value={index} onChange={e=>set(+e.target.value)}>{data.scenarios.map((s,j)=><option key={j} value={j}>{s.name}</option>)}</select>
      <small>Choose which release should include these backlog items. Existing selections stay in place.</small>
    </div>
    {!!alreadyIncluded.length&&<div className="release-notice" role="status">
      <strong>Already in {target.name} ({alreadyIncluded.length})</strong>
      {list(alreadyIncluded)}
      {allIncluded?'Nothing to add. Choose another release or close this window.':'Only new items will be added.'}
    </div>}
    {!allIncluded&&<>
      <div className="grid gap-3">
        <label><input type="checkbox" checked={smart} onChange={e=>suggest(e.target.checked)}/> Only add work that fits the remaining capacity</label>
        {smart&&<small>We check items in priority order, including required work first. We skip items with missing estimates or unresolved dependencies. Other combinations may fit too.</small>}
        {hasParentChoice&&<label><input type="checkbox" checked={leaves} onChange={e=>check(e.target.checked)}/> Skip new parent items when their children are selected
          <small>If you include a parent, only its selected children count toward effort.</small></label>}
      </div>
      {!!added.length&&<div><strong>Items to add ({added.length})</strong>{list(added)}</div>}
      {!!skipped.length&&<div><strong>Skipped ({skipped.length})</strong>{list(skipped)}</div>}
      <div className="box" aria-live="polite">
        <dl className="comparison-stats">
          <dt>Team capacity</dt><dd>{formatEffort(stats.capacity,plan.unit)}</dd>
          <dt>Current workload</dt><dd>{formatEffort(existing.effort,plan.unit)}</dd>
          <dt>After adding</dt><dd><strong>{formatEffort(stats.effort,plan.unit)}</strong></dd>
          {total>0&&<><dt>Share of known backlog value</dt><dd>{valueShare(stats.value,total)}</dd></>}
        </dl>
        <strong className={stats.overloaded?'problem':stats.missing.length?'caution':'text-emerald-800'}>{capacityStatus(stats)}</strong>
        {!!stats.missing.length&&<p>Workload counts estimated items only. Missing estimates ({stats.missing.length}).</p>}
      </div>
      {!!warnings.length&&<ul className="caution">{warnings.map(w=><li key={w}>{w}</li>)}</ul>}
      {!canAdd&&<strong className="release-notice" role="status">{smart?'No items qualify. Review the warnings or turn off the capacity filter.':'Nothing to add. Review the skipped items or choose another release.'}</strong>}
    </>}
    <footer><button onClick={close}>{canAdd?'Cancel':'Close window'}</button>
      {canAdd&&<button className="primary" onClick={()=>{
        change({...data,active:index,scenarios:data.scenarios.map((s,j)=>j===index?plan:s)})
        close();go('ScopeShift')
      }}>Add {added.length} {added.length===1?'item':'items'}</button>}
    </footer>
  </div></Dialog>
}
