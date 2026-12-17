import { useEffect, useRef, useState } from 'react'
import { CircleHelp, ClipboardList, FlaskConical, History, ListChecks, MessagesSquare, Plus } from 'lucide-react'
import { StartRequest } from './StartRequest'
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
import { Play, Activity, Controls, EditForm, roleOptions, type RoleChoice } from './Play'
import { readLocal, writeLocal } from './storage'
import { archive, readArchive } from './archive'
import './agents.css'

const fresh=(agent='procurement')=>start(agent,'REQ-'+uid().toUpperCase())
const unused=(s:Session)=>s.state==='Idle'&&!Object.keys(s.fields).length&&!s.log.length&&!s.messages.some(m=>m.source==='User')
const tabs = [
  ['Playground',MessagesSquare],['Activity log',ClipboardList],
  ['Scenario Builder',ListChecks],['Evaluation Lab',FlaskConical],
] as const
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
  const [dialog,open]=useState('')
  const [draft,update]=useState('')
  const starting=!script && s.state==='Idle' && !Object.keys(s.fields).length && !s.messages.some(m=>m.source==='User')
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
      if(!instant&&!mode.client)await new Promise(r=>setTimeout(r,240))
      if(token!==epoch.current)return
      const next=await turn(s,text,mode.client)
      if(epoch.current===token){
        if(starting)update('')
        set(list=>[next,...list.slice(1)])
        return true
      }
    }catch{if(epoch.current===token)mode.failed('Please retry your last message.')}
    finally{if(token===epoch.current){pendingText.current='';lock.current=false;work(false)}}
  }
  function launch(session:Session){
    scriptSet(undefined)
    set(list=>[session,...list.filter((old,i)=>old.id!==session.id&&(i!==0||!unused(old)))])
    view('Playground')
    open('')
    window.scrollTo(0,0)
  }
  const close=()=>open('')
  const rolePicker=<label>Test role<select value={s.role} onChange={e=>act({role:e.target.value as RoleChoice})}>{roleOptions}</select></label>
  const stop=()=>mode.stop('Generation stopped. Simulation Mode is active.')
  const historyList=sessions.filter(session=>!unused(session))
  const guiding=!!script&&script.index<script.c.script.length
  async function nextStep(){
    if(!script||lock.current)return
    const event=eventFor(script.c.script[script.index])
    if('text' in event){
      if(!await send(event.text))return
    }else act(event)
    scriptSet({...script,index:script.index+1})
  }
  return <div className="agents">
    <div className="heading agent-row">
      <div><h1>Agent Scenarios</h1><p>Simulate business requests at {company} using fictional data.</p></div>
      <fieldset disabled={busy} className="play-tools">
        <div className="instant-group">
          <label title="Skip the short pause before simulated replies. AI processing speed stays the same.">
            <input type="checkbox" checked={instant} onChange={e=>setInstant(e.target.checked)}/>Instant mode
          </label>
          <button className="icon" aria-label="What is Instant mode?" onClick={()=>open('Instant mode')}><CircleHelp/></button>
        </div>
        <button onClick={()=>open('Conversation history')}><History/>History</button>
        {(!starting||tab!=='Playground')&&<button className="primary" onClick={()=>launch(fresh(s.agent))}><Plus/>New request</button>}
      </fieldset>
    </div>
    <div className="agent-tabs">{tabs.map(([t,Icon])=><button disabled={busy} key={t} aria-pressed={tab===t} onClick={()=>view(t)}><Icon/>{t}</button>)}</div>
    {mode.panel}
    {(blocked||error)&&<p className="warning">Session storage unavailable or full. Export before leaving. Older data has been preserved.</p>}
    {(stored.blocked||history.blocked||results.blocked||storageError)&&<p className="warning">Scenario or report storage is unreadable or full. Changes may be temporary. Export results before leaving.</p>}
    {tab==='Scenario Builder'?<Builder data={product.data} custom={custom} save={save} launch={rehearsal} evaluate={c=>execute([c])}/>:
    tab==='Evaluation Lab'?<div className="agent-stack">
      <fieldset disabled={busy}><Lab {...product} reports={reports} custom={custom} execute={execute} replay={rehearsal}/></fieldset>
      <ComparisonView reports={comparisons} active={mode.client?mode.model.id:undefined} run={compare} running={busy} stop={()=>mode.stop('Evaluation stopped. Simulation Mode is active.')} count={count}/>
    </div>:<>
    {!!s.faults.length&&<p className="warning mb-3">Active conditions — {s.faults.join(', ')}</p>}
    {script&&tab==='Playground'&&<div className="unit-note agent-row mb-3 walkthrough">
      <div><strong>{script.c.name}</strong><small>{guiding?'Select the numbered step to continue.':'Walkthrough complete.'}</small></div>
      {guiding?<button className="primary compact" disabled={busy} onClick={nextStep}>
        Step {script.index+1} of {script.c.script.length} — {script.c.script[script.index].replace(/^Role: /,'Switch to ')}
      </button>:<span>Expected {script.c.expected}. Actual result — {s.state}.</span>}
      {guiding&&<button className="guide-link" disabled={busy} onClick={()=>scriptSet(undefined)}>Continue on my own</button>}
      <button className="guide-link" disabled={busy} onClick={()=>rehearsal(script.c)}>Reset scenario</button>
    </div>}
    {tab!=='Playground'?<Activity session={s}/>:starting?<>
      <StartRequest agent={s.agent} choose={value=>launch(fresh(value))} ai={!!mode.client} busy={busy} send={send}
        stop={stop} custom={custom} launch={rehearsal} draft={draft} update={update}/>
      <details className="play-settings"><summary>Simulation controls and test role</summary>
        <fieldset disabled={busy}>{rolePicker}
          <button className="compact my-3" onClick={()=>open('Edit request')}>Edit details</button>
          <Controls session={s} act={act}/>
        </fieldset>
      </details>
    </>:<Play key={s.id} session={s} act={event=>{scriptSet(undefined);act(event)}}
      send={text=>{scriptSet(undefined);void send(text)}} busy={busy} stop={stop} guiding={guiding} rolePicker={rolePicker}
      restart={()=>launch({...fresh(s.agent),rules:{...s.rules}})}/>}
    </>}
    <p className="agent-disclosure">Business actions in this workspace are simulated. Browser AI processes language locally and does not perform real enterprise transactions.</p>
    {dialog==='Edit request'&&<EditForm session={s} act={act} dialog={dialog} close={close}/>}
    {dialog==='Instant mode'&&<Dialog title={dialog} close={close}>
      <p>Instant mode skips the short pause before a simulated reply. Keep it on to test steps quickly.</p>
      <p className="mt-3">Turn it off to see a brief processing indicator. This setting does not speed up Browser AI or change the approval rules.</p>
    </Dialog>}
    {dialog==='Conversation history'&&<Dialog title={dialog} close={close} wide>
      {!historyList.length?<p>Send your first request to see it here.</p>:<>
        <p>Choose a conversation to resume it. Your current request stays in history.</p>
        {historyList.map(session=><button key={session.id} className="guide-choice" onClick={()=>launch(session)}>
          <span>{agents[session.agent].name} — {session.state}
            <small>{session.messages.find(m=>m.source==='User')?.text.slice(0,90)||'Configured request'}</small>
            <small>{session.id}</small>
          </span>
        </button>)}
      </>}
      {(historyList.length>0||blocked)&&<footer><button className="guide-link" onClick={()=>{close();ask(true)}}>Reset sessions</button></footer>}
    </Dialog>}
    {reset&&<Dialog title="Reset simulated sessions?" close={()=>ask(false)}>
      <p>Remove all agent conversations and restore the synthetic starting state? Product data and evaluation reports are separate.</p>
      <footer><button onClick={()=>ask(false)}>Cancel</button><button className="danger" onClick={()=>{scriptSet(undefined);set([fresh()]);view('Playground');block(false);ask(false)}}>Reset sessions</button></footer>
    </Dialog>}
  </div>
}
