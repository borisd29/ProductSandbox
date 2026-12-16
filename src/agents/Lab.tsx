import { useState } from 'react'
import { Dialog } from '../Dialog'
import { backlogValue, inputLimits, itemKey, nextItemId, timeInHours, units, type Item, type Workspace } from '../model'
import { blankRequirements, categories, steps } from '../requirements'
import { agents } from './world'
import { builtins, metrics, type Report, type Result, type Scenario } from './scenarios'
import { download } from './storage'
import { uid } from './Builder'
export type Product={data:Workspace;change:(data:Workspace)=>void;navigate:(proof:boolean,id?:number)=>void}

function Feedback({row,data,change,navigate}:Product&{row:Result}){
  const [dialog,open]=useState('')
  const close=()=>open('')
  const c=row.config
  const feature=data.items.find(i=>i.id===c.feature)
  const [target,pick]=useState(c.feature??data.items[0]?.id)
  const item=data.items.find(i=>i.id===target)
  const existing=data.items.find(i=>i.proposal===c.id)
  const category=categories[c.category]
  const gap=item?.spec?.coverage[c.category]?.status!=='covered'
  const criterion=item?.spec?.criteria.find(a=>a.proposal===c.id)
  const unit=data.scenarios[data.active].unit
  return <div className="feedback">
    <strong>Product follow-up</strong>
    <p>{feature?'Linked to '+itemKey(feature,data.prefix)+' '+feature.title:c.feature?'Original feature unavailable':'No feature linked to this test.'}</p>
    {feature?.spec&&<p>Story — {Object.values(feature.spec.story).join(' / ')}</p>}
    {c.criterion&&<p>Linked result — {feature?.spec?.criteria.find(a=>a.id===c.criterion)?.then||'Criterion unavailable'}</p>}
    <label>Review coverage for<select value={item?.id??''} onChange={e=>pick(+e.target.value)}>
      <option value="">Choose feature</option>{data.items.map(i=><option key={i.id} value={i.id}>{itemKey(i,data.prefix)} {i.title}</option>)}
    </select></label>
    {item&&<p>{category[0]} — {gap?'Review this coverage gap. '+category[1]:'Marked covered. Check that the examples reflect this test.'}</p>}
    <div className="agent-buttons mt-3">
      {item&&<button className="compact" onClick={()=>navigate(true,item.id)}>Open SpecProof</button>}
      {item&&<button className="compact" disabled={!!criterion} onClick={()=>open('Propose criterion')}>{criterion?'Criterion proposed':'Propose criterion'}</button>}
      {existing?<button onClick={()=>navigate(false)}>View {itemKey(existing,data.prefix)} in ScopeShift</button>:
        (!row.passed||item&&gap)&&<button className="compact" onClick={()=>open('Propose backlog item')}>Propose backlog item</button>}
    </div>
    {dialog&&<Dialog title={dialog} close={close}><form onSubmit={e=>{
      e.preventDefault()
      const form=new FormData(e.currentTarget)
      const get=(k:string)=>String(form.get(k)).trim()
      if(dialog==='Propose criterion'&&item&&!criterion){
        const spec=item.spec??blankRequirements()
        const addition={id:uid(),proposal:c.id,given:get('given'),when:get('when'),then:get('then'),verified:false}
        change({...data,items:data.items.map(i=>i.id===item.id?{...i,spec:{...spec,criteria:[...spec.criteria,addition]}}:i)})
      }else if(!existing&&dialog==='Propose backlog item'){
        const id=nextItemId(data)
        const estimate=Number(get('effort'))
        const task:Item={id,proposal:c.id,title:get('title'),priority:'Medium',value:+get('value'),
          ...(unit==='points'?{points:estimate}:{hours:timeInHours(estimate,unit)})}
        change({...data,items:[task,...data.items],nextId:id+1})
      }
      close()
    }}>
      {dialog==='Propose criterion'?<>
        <p>Review the draft for {item?.title}. It will be unverified and will not change coverage.</p>
        {steps.map((key,i)=><label key={key}>{['Given','When','Then'][i]}<textarea name={key} required defaultValue={[
          c.faults.join(', ')||c.description,c.script.join(' → '),'The request ends in '+c.expected+(c.forbidden.length?' without '+c.forbidden.join(', '):'')
        ][i]}/></label>)}
      </>:<>
        <p>New item only. No release selection will change. Current backlog score is {backlogValue(data.items)}.</p>
        <label>Title<input required pattern=".*\S.*" maxLength={120} name="title" defaultValue={('Review '+category[0].toLowerCase()+' for '+c.name).slice(0,120)}/></label>
        <label>{units[unit]}<input name="effort" required type="number" {...inputLimits(unit)} defaultValue={unit==='points'?3:1}/></label>
        <label>Business value (1–100)<input name="value" required type="number" min={1} max={100} defaultValue={50}/></label>
      </>}
      <footer><button type="button" onClick={close}>Cancel</button><button className="primary">{dialog==='Propose criterion'?'Add unverified criterion':'Create backlog item'}</button></footer>
    </form></Dialog>}
  </div>
}

export function Lab({custom,reports,execute,replay,...product}:Product&{custom:Scenario[];reports:Report[];execute:(cases:Scenario[])=>void;replay:(c:Scenario)=>void}){
  const [agent,filter]=useState('')
  const [outcome,set]=useState('')
  const [session,pick]=useState('')
  const all=[...custom,...builtins]
  const report=reports.find(r=>r.id===session)??reports[0]
  const [test,choose]=useState('')
  const run=(cases:Scenario[])=>{pick('');set('');filter('');execute(cases)}
  const shown=report?.results.filter(r=>(!agent||agent===r.config.agent)&&(!outcome||(outcome==='Pass')===r.passed))??[]
  return <section className="agent-card">
    <h2>Simulation evaluation</h2>
    <p>Deterministic tests run in isolated synthetic sessions. No model or real business systems are used.</p>
    <div className="agent-toolbar mt-4">
      <label>Test case<select value={test} onChange={e=>choose(e.target.value)}>{all.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      <button onClick={()=>run([all.find(c=>c.id===test)??all[0]])}>Run test</button>
      <button className="primary" onClick={()=>run(all)}>Run all ({all.length})</button>
    </div>
    {!report?<p>Choose a test or run the suite to see measured outcomes.</p>:<>
      <div className="agent-toolbar">
        <label>Evaluation history<select value={report.id} onChange={e=>pick(e.target.value)}>{reports.map(r=><option key={r.id} value={r.id}>{r.when} ({r.results.length})</option>)}</select></label>
        <button onClick={()=>download('simulation-'+report.id,report)}>Export results JSON</button>
      </div>
      <div className="lab-metrics">{Object.entries(metrics(report.results)).map(([k,v])=><div key={k}><small>{k}</small><strong>{v}</strong></div>)}</div>
      <details><summary>Metric definitions</summary><p>Rates use the entire selected run before filtering. Pass requires the expected state, routing, handoff and action assertions. Completion counts only tests expecting completion. Intervention counts approvals or handoffs. Policy checks use cases with forbidden actions or required approval. Recovery counts expected completions with Retry and a prior failure. Steps include scripted role and condition changes. N/A means no eligible tests.</p></details>
      <div className="agent-toolbar mt-4">
        <label>Agent filter<select value={agent} onChange={e=>filter(e.target.value)}><option value="">All agents</option>{Object.entries(agents).map(([k,t])=><option key={k} value={k}>{t.name}</option>)}</select></label>
        <label>Outcome<select value={outcome} onChange={e=>set(e.target.value)}><option value="">All outcomes</option><option>Pass</option><option>Fail</option></select></label>
      </div>
      {!shown.length&&<p>No results match these filters.</p>}
      {shown.map(row=><details key={report.id+row.config.id} className="lab-result">
        <summary>{row.passed?'Pass':'Fail'} — {row.config.name} ({row.actual})</summary>
        <p>Expected {row.config.expected}, observed {row.actual}. Approval expected / actual — {String(row.config.approval)} / {String(row.approval)}. Escalation — {String(row.config.escalation)} / {String(row.escalation)}.</p>
        {row.errors.map((e,i)=><p key={i} className="warning">{e}</p>)}
        <p>Required — {row.config.required.join(', ')||'None'}. Forbidden — {row.config.forbidden.join(', ')||'None'}. Observed — {row.actions.join(', ')}.</p>
        <div className="agent-buttons mt-3"><button onClick={()=>replay(row.config)}>Replay in Playground</button><button onClick={()=>run([row.config])}>Run again</button></div>
        <details><summary>Execution details</summary><pre>{JSON.stringify({config:row.config,log:row.log},null,2)}</pre></details>
        <Feedback row={row} {...product}/>
      </details>)}
    </>}
  </section>
}
