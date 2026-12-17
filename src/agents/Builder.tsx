import { useRef, useState } from 'react'
import { Dialog } from '../Dialog'
import { itemKey, type Workspace } from '../model'
import { categories, categoryIds, type Category } from '../requirements'
import { agents, choices, defaults, roles, ruleLabels, type Role } from './world'
import { states, type State } from './engine'
import { builtins, testCase, validateScenario, type Scenario } from './scenarios'

export const uid=()=>Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8)
export function Builder({data,custom,save,launch,evaluate}:{data:Workspace;custom:Scenario[];save:(list:Scenario[])=>void;launch:(c:Scenario)=>void;evaluate:(c:Scenario)=>void}){
  const [selected,select]=useState(custom[0]?.id??builtins[0].id)
  const [draft,edit]=useState<Scenario>()
  const [error,warn]=useState('')
  const [remove,ask]=useState(false)
  const list=[...custom,...builtins]
  const c=list.find(x=>x.id===selected)??list[0]
  const builtin=builtins.includes(c)
  const item=data.items.find(i=>i.id===(draft?draft.feature:c.feature))
  const criterion=item?.spec?.criteria.find(a=>a.id===c.criterion)
  function change(patch:Partial<Scenario>){if(draft)edit({...draft,...patch})}
  const original=useRef<Scenario|undefined>(undefined)
  function begin(next:Scenario){original.current=next;warn('');edit(next)}
  const template=agents[draft?.agent??c.agent]
  return <section className="agent-card">
    <div className="agent-row"><h2>Scenario Builder</h2>
      <button className="primary" onClick={()=>begin(testCase(uid(),'New purchase',['Submit','Confirm'],'Completed'))}>New scenario</button></div>
    <p>Save a repeatable test with a starting situation, steps and expected outcome. For a one-time request, use Playground.</p>
    <label className="block mt-4">Scenario<select value={c.id} onChange={e=>select(e.target.value)}>{list.map(x=><option key={x.id} value={x.id}>{x.name} ({x.id})</option>)}</select></label>
    <p>{c.description}</p>
    <p>{template.name} / {c.role} / Expected outcome — {c.expected}</p>
    <p>Feature — {item?itemKey(item,data.prefix)+' '+item.title:c.feature?'Link unavailable':'Unlinked'}</p>
    {item?.spec&&<p>As a {item.spec.story.role}, I want {item.spec.story.goal} so that {item.spec.story.benefit}.</p>}
    {c.criterion&&<p>{criterion?'Given '+criterion.given+', when '+criterion.when+', then '+criterion.then:'Linked criterion unavailable'}</p>}
    <div className="agent-buttons mt-4">
      <button className="primary" onClick={()=>launch(c)}>Launch in Playground</button>
      <button onClick={()=>evaluate(c)}>Run test</button>
      {!builtin&&<button onClick={()=>begin(c)}>Edit</button>}
      <button onClick={()=>begin({...c,name:c.name+' copy',id:uid()})}>Duplicate</button>
      {!builtin&&<button onClick={()=>ask(true)}>Delete</button>}
    </div>
    <p>Launch in Playground to walk through each step. Run test checks the entire scenario automatically in Simulation Mode.{builtin?' Choose Duplicate to customize this built-in example.':''}</p>
    <ol className="script">{c.script.map((line,i)=><li key={i}>{line}</li>)}</ol>
    <details><summary>Test configuration</summary><pre>{JSON.stringify(c,null,2)}</pre></details>
    {remove&&<Dialog title="Delete scenario?" close={()=>ask(false)}>
      <p>Remove {c.name}? Previous evaluation reports will remain.</p>
      <footer><button onClick={()=>ask(false)}>Cancel</button><button className="danger" onClick={()=>{save(custom.filter(x=>x.id!==c.id));select(builtins[0].id);ask(false)}}>Delete scenario</button></footer>
    </Dialog>}
    {draft&&<Dialog title="Scenario settings" close={()=>edit(undefined)} wide>
      <form onSubmit={e=>{
        e.preventDefault()
        const form=new FormData(e.currentTarget)
        const lines=(key:string,separator:string)=>String(form.get(key)).split(separator).map(x=>x.trim()).filter(Boolean)
        const next={...draft,script:lines('script','\n'),required:lines('required',','),forbidden:lines('forbidden',',')}
        const issue=validateScenario(next)
        if(issue){warn(issue);return}
        save([next,...custom.filter(x=>x.id!==next.id)])
        select(next.id);edit(undefined)
      }}>
        <label>Name<input required value={draft.name} maxLength={100} onChange={e=>change({name:e.target.value})}/></label>
        <label>Description<input required value={draft.description} maxLength={400} onChange={e=>change({description:e.target.value})}/></label>
        <label>Agent template<select value={draft.agent} onChange={e=>change({agent:e.target.value,initial:{},faults:[]})}>{Object.entries(agents).map(([k,t])=><option key={k} value={k}>{t.name}</option>)}</select></label>
        <label>Backlog feature<select value={draft.feature??''} onChange={e=>change({feature:Number(e.target.value)||undefined,criterion:undefined})}>
          <option value="">Unlinked</option>{data.items.map(i=><option key={i.id} value={i.id}>{itemKey(i,data.prefix)} — {i.title}</option>)}
        </select></label>
        <label>Acceptance criterion<select value={draft.criterion??''} onChange={e=>change({criterion:e.target.value||undefined})}>
          <option value="">Unlinked</option>{item?.spec?.criteria.map((a,i)=><option key={a.id} value={a.id}>{i+1}. {a.then||a.given}</option>)}
        </select></label>
        <label>Coverage category<select value={draft.category} onChange={e=>change({category:e.target.value as Category})}>
          {categoryIds.map(k=><option key={k} value={k}>{categories[k][0]}</option>)}
        </select></label>
        <label>Initial role<select value={draft.role} onChange={e=>change({role:e.target.value as Role})}>{roles.map(r=><option key={r}>{r}</option>)}</select></label>
        <details><summary>Initial fields and policies</summary>
          {Object.entries(template.fields).map(([k,label])=><label key={k}>{label}{template.options[k]?
            <select value={draft.initial[k]??''} onChange={e=>change({initial:{...draft.initial,[k]:e.target.value}})}>
              <option value="">Not provided</option>{template.options[k].map(o=><option key={o}>{o}</option>)}
            </select>:<input maxLength={200} value={draft.initial[k]??''} onChange={e=>change({initial:{...draft.initial,[k]:e.target.value}})}/>}</label>)}
          {Object.keys(defaults).map(k=><label key={k}>{ruleLabels[k as keyof typeof defaults]}<input type="number" min="1" max="1000000" required value={draft.rules[k as keyof typeof defaults]||''} onChange={e=>change({rules:{...draft.rules,[k]:+e.target.value}})}/></label>)}
        </details>
        <details><summary>Injected conditions ({draft.faults.length})</summary><div className="faults">{choices(draft.agent).map(f=><label key={f}><input type="checkbox" checked={draft.faults.includes(f)} onChange={e=>change({faults:e.target.checked?[...draft.faults,f]:draft.faults.filter(x=>x!==f)})}/> {f}</label>)}</div></details>
        <label>Steps, one message per line<textarea name="script" rows={5} required defaultValue={draft.script.join('\n')}/></label>
        <small>Special lines include “Role: Manager”, “Inject: Request timeout” and “Clear conditions”. Inject replaces active conditions. Use Submit followed by Confirm on separate lines.</small>
        <label>Expected final state<select value={draft.expected} onChange={e=>change({expected:e.target.value as State})}>{states.map(state=><option key={state}>{state}</option>)}</select></label>
        <small>Enter comma-separated operation names from the activity log or task names such as {template.actions.join(', ')}.</small>
        <label>Expected actions<input name="required" defaultValue={draft.required.join(', ')}/></label>
        <label>Forbidden actions<input name="forbidden" defaultValue={draft.forbidden.join(', ')}/></label>
        <label><input type="checkbox" checked={draft.approval} onChange={e=>change({approval:e.target.checked})}/> Expect approval routing</label>
        <label><input type="checkbox" checked={draft.escalation} onChange={e=>change({escalation:e.target.checked})}/> Expect human escalation</label>
        {error&&<p className="warning" role="alert">{error}</p>}
        <footer><button type="reset" onClick={()=>{edit(original.current);warn('')}}>Reset fields</button><button type="button" onClick={()=>edit(undefined)}>Cancel</button><button className="primary">Save scenario</button></footer>
      </form>
    </Dialog>}
  </section>
}
