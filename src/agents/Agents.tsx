import { useEffect, useRef, useState } from 'react'
import { useMode } from './Mode'
import { turn } from './hybrid'
import { ComparisonView } from './ComparisonView'
import { probeOne, probes, type Comparison, type ProbeRow } from './comparison'
import { Builder, uid } from './Builder'
import { Lab, type Product } from './Lab'
import { eventFor, evaluate, prepare, run, validateScenario, type Report, type Scenario } from './scenarios'
import { notify } from './engine'
import { Dialog } from '../Dialog'
import { agents, company, roles } from './world'
import { start, states, step, type Event, type Session } from './engine'
import { Play, Activity, roleOptions, type RoleChoice } from './Play'
import { readLocal, writeLocal } from './storage'
import { archive, readArchive } from './archive'
import './agents.css'

const fresh=(agent='procurement')=>start(agent,'REQ-'+Date.now().toString(36).toUpperCase())
function valid(s:Session){
  return typeof s.id==='string' && Object.hasOwn(agents,s.agent)&&states.includes(s.state)&&roles.includes(s.role)&&!!s.fields&&!!s.rules&&
    Object.values(s.fields).every(v=>typeof v==='string') && ['threshold','limit','receipt','duration'].every(k=>Number.isSafeInteger(s.rules[k as keyof typeof s.rules])) &&
    [s.done,s.messages,s.log,s.faults].every(Array.isArray) && s.messages.every(m=>typeof m.text==='string') &&
    s.log.every(e=>typeof e.operation==='string'&&typeof e.result==='string') && (!s.handoff||Array.isArray(s.handoff.pending)&&!!s.handoff.collected)
}
function validReport(r:Report){
  return typeof r.id==='string'&&typeof r.when==='string'&&Array.isArray(r.results)&&r.results.every(x=>x.config&&Array.isArray(x.actions)&&Array.isArray(x.errors)&&!validateScenario(x.config))
}
export default function Agents(product:Product){
  const [stored]=useState(()=>readLocal<Scenario[]>('custom',[],list=>Array.isArray(list)&&list.every(c=>!validateScenario(c))))
  const [history]=useState(()=>readLocal<Report[]>('reports',[],list=>Array.isArray(list)&&list.every(validReport)))
  const [results]=useState(()=>readLocal<Comparison[]>('comparisons',[],list=>Array.isArray(list)&&list.every(r=>typeof r.status==='string'&&typeof r.model==='string'&&typeof r.when==='string'&&Array.isArray(r.rows)&&r.rows.every(x=>x.actual&&x.baseline&&x.probe?.expected?.fields))))
  const [comparisons,store]=useState(results.value)
  const [count,advance]=useState(0)
  const [custom,configure]=useState(stored.value)
  const [reports,record]=useState(history.value)
  const [storageError,storageWarn]=useState(false)
  useEffect(()=>{
    let active=true
    readArchive().then(rows=>{
      if(!active)return
      const verified=rows.filter(validReport)
      if(rows.length!==verified.length)storageWarn(true)
      record(current=>[...current,...verified.filter(r=>!current.some(c=>c.id===r.id))].sort((a,b)=>b.when.localeCompare(a.when)))
    }).catch(()=>storageWarn(true))
    return ()=>{active=false}
  },[])
  const [script,scriptSet]=useState<{c:Scenario;index:number}>()
  function save(list:Scenario[]){
    configure(list)
    if(stored.blocked||!writeLocal('custom',list))storageWarn(true)
  }
  function execute(cases:Scenario[]){
    const results=cases.map(c=>evaluate(c,run(c)))
    const list=[{id:uid(),when:new Date().toISOString(),results},...reports]
    record(list)
    void archive(list[0]).catch(()=>storageWarn(true))
    view('Evaluation Lab')
  }
  function rehearsal(c:Scenario){
    launch(prepare(c,'REQ-'+uid()))
    scriptSet({c,index:0})
  }
  const [initial]=useState(()=>readLocal('sessions',[fresh()],list=>Array.isArray(list)&&list.length>0&&list.every(valid)))
  const [sessions,set]=useState(initial.value)
  const [blocked,block]=useState(initial.blocked)
  const [error,fail]=useState(false)
  const [reset,ask]=useState(false)
  const [tab,view]=useState('Playground')
  const s=sessions[0]
  useEffect(()=>{if(!blocked)fail(!writeLocal('sessions',sessions))},[sessions,blocked])
  const [busy,work]=useState(false)
  const [instant,setInstant]=useState(true)
  const lock=useRef(false)
  const epoch=useRef(0)
  const pendingText=useRef('')
  const mode=useMode(message=>{
    const interrupted=pendingText.current
    pendingText.current=''
    epoch.current++;lock.current=false;work(false)
    set(list=>{
      const current={...list[0],messages:[...list[0].messages]}
      if(interrupted){
        notify(current,interrupted,'User')
        notify(current,'This message was interrupted. No action was taken. Please send it again.')
      }
      notify(current,message)
      return [current,...list.slice(1)]
    })
  })
  const act=(event:Event)=>{if(!lock.current)set(list=>[step(list[0],event),...list.slice(1)])}
  async function compare(){
    if(lock.current||!mode.client)return
    lock.current=true;work(true);advance(0)
    const token=epoch.current
    const rows:ProbeRow[]=[]
    let status='Completed'
    try {
      for(const probe of probes){
        const row=await probeOne(probe,mode.client)
        if(epoch.current!==token){status='Stopped';break}
        rows.push(row)
        advance(rows.length)
      }
    }catch(e){
      status='Interrupted at test '+(rows.length+1)+' — '+String(e)
      if(epoch.current===token)mode.failed(status)
    }finally{
      const list=[{when:new Date().toISOString(),model:mode.model.id,rows,status},...comparisons]
      store(list)
      if(results.blocked||!writeLocal('comparisons',list))storageWarn(true)
      if(epoch.current===token){lock.current=false;work(false)}
    }
  }
  async function send(text:string){
    if(lock.current)return
    pendingText.current=text
    lock.current=true;work(true)
    const token=epoch.current
    try {
      if(!instant)await new Promise(r=>setTimeout(r,240))
      if(token!==epoch.current)return
      const next=await turn(s,text,mode.client)
      if(epoch.current===token)set(list=>[next,...list.slice(1)])
    }catch{if(epoch.current===token)mode.failed('Please retry your last message.')}
    finally{if(token===epoch.current){pendingText.current='';lock.current=false;work(false)}}
  }
  function launch(session:Session){scriptSet(undefined);set(list=>[session,...list.filter(old=>old.id!==session.id)]);view('Playground')}
  return <div className="agents">
    <div className="heading"><h1>Agent Scenarios</h1><p>Test decisions and handoffs at {company}. All company data is synthetic.</p></div>
    {mode.panel}
    <p className="agent-disclosure">Business actions in this workspace are simulated. Browser AI processes language locally and does not perform real enterprise transactions.</p>
    {(blocked||error)&&<p className="warning">Session storage unavailable or full. Export before leaving. Older data has been preserved.</p>}
    {(stored.blocked||history.blocked||results.blocked||storageError)&&<p className="warning">Scenario or report storage is unreadable or full. Changes may be temporary. Export results before leaving.</p>}
    <div className="agent-tabs">{['Playground','Activity log','Scenario Builder','Evaluation Lab'].map(t=><button disabled={busy} key={t} aria-pressed={tab===t} onClick={()=>view(t)}>{t}</button>)}</div>
    {tab==='Scenario Builder'?<Builder data={product.data} custom={custom} save={save} launch={rehearsal} evaluate={c=>execute([c])}/>:
    tab==='Evaluation Lab'?<div className="agent-stack">
      <ComparisonView reports={comparisons} active={mode.client?mode.model.id:undefined} run={compare} running={busy} stop={()=>mode.stop('Evaluation stopped. Simulation Mode is active.')} count={count}/>
      <fieldset disabled={busy}><Lab {...product} reports={reports} custom={custom} execute={execute} replay={rehearsal}/></fieldset>
    </div>:<>
    <fieldset disabled={busy} className="agent-toolbar">
      <label>Agent<select value={s.agent} onChange={e=>launch(fresh(e.target.value))}>{Object.entries(agents).map(([k,t])=><option key={k} value={k}>{t.name}</option>)}</select></label>
      <label>Test role<select value={s.role} onChange={e=>act({role:e.target.value as RoleChoice})}>{roleOptions}</select></label>
      <label>Conversation history<select value={s.id} onChange={e=>launch(sessions.find(x=>x.id===e.target.value)!)}>{sessions.map(x=><option key={x.id} value={x.id}>{x.id} / {x.state}</option>)}</select></label>
      <button onClick={()=>launch({...fresh(s.agent),rules:{...s.rules}})}>Restart</button>
      <button className="guide-link" onClick={()=>ask(true)}>Reset sessions</button>
      <label><input type="checkbox" checked={instant} onChange={e=>setInstant(e.target.checked)}/> Instant mode</label>
    </fieldset>
    {!!s.faults.length&&<p className="warning mb-3">Active conditions — {s.faults.join(', ')}</p>}
    {script&&<div className="unit-note agent-row mb-3">
      <strong>{script.c.name}</strong>
      {script.index<script.c.script.length?<button className="compact" disabled={busy} onClick={()=>{
        const event=eventFor(script.c.script[script.index])
        if('text' in event)void send(event.text)
        else act(event)
        scriptSet({...script,index:script.index+1})
      }}>Step {script.index+1} — {script.c.script[script.index]}</button>:<span>Script finished. Expected {script.c.expected}.</span>}
      <button className="guide-link" disabled={busy} onClick={()=>rehearsal(script.c)}>Reset scenario</button>
    </div>}
    {tab==='Playground'?<Play key={s.id} session={s} act={act} send={send} busy={busy} stop={()=>mode.stop('Generation stopped. Simulation Mode is active.')}/>:<Activity session={s}/>}
    </>}
    {reset&&<Dialog title="Reset simulated sessions?" close={()=>ask(false)}>
      <p>Remove all agent conversations and restore the synthetic starting state? Product data and evaluation reports are separate.</p>
      <footer><button onClick={()=>ask(false)}>Cancel</button><button className="danger" onClick={()=>{scriptSet(undefined);set([fresh()]);block(false);ask(false)}}>Reset sessions</button></footer>
    </Dialog>}
  </div>
}
