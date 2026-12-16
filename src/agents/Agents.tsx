import { useEffect, useState } from 'react'
import { Dialog } from '../Dialog'
import { agents, company, roles } from './world'
import { start, states, step, type Event, type Session } from './engine'
import { Play, Activity, roleOptions, type RoleChoice } from './Play'
import { readLocal, writeLocal } from './storage'
import './agents.css'

const fresh=(agent='procurement')=>start(agent,'REQ-'+Date.now().toString(36).toUpperCase())
function valid(s:Session){
  return Object.hasOwn(agents,s.agent)&&states.includes(s.state)&&roles.includes(s.role)&&!!s.fields&&!!s.rules&&
    [s.done,s.messages,s.log,s.faults].every(Array.isArray)
}
export default function Agents(){
  const [initial]=useState(()=>readLocal('sessions',[fresh()],list=>Array.isArray(list)&&list.length>0&&list.every(valid)))
  const [sessions,set]=useState(initial.value)
  const [blocked,block]=useState(initial.blocked)
  const [error,fail]=useState(false)
  const [reset,ask]=useState(false)
  const [tab,view]=useState('Playground')
  const s=sessions[0]
  useEffect(()=>{if(!blocked)fail(!writeLocal('sessions',sessions))},[sessions,blocked])
  const act=(event:Event)=>set(list=>[step(list[0],event),...list.slice(1)])
  const send=(text:string)=>act({text})
  function launch(session:Session){set(list=>[session,...list.filter(old=>old.id!==session.id)]);view('Playground')}
  return <div className="agents">
    <div className="heading"><h1>Agent Scenarios</h1><p>Test decisions and handoffs at {company}. All company data is synthetic.</p></div>
    <div className="agent-mode"><strong>Simulation Mode</strong></div>
    <p className="agent-disclosure">Business actions in this workspace are simulated. Browser AI processes language locally and does not perform real enterprise transactions.</p>
    {(blocked||error)&&<p className="warning">Session storage unavailable or full. Export before leaving. Older data has been preserved.</p>}
    <div className="agent-tabs">{['Playground','Activity log'].map(t=><button key={t} aria-pressed={tab===t} onClick={()=>view(t)}>{t}</button>)}</div>
    <div className="agent-toolbar">
      <label>Agent<select value={s.agent} onChange={e=>launch(fresh(e.target.value))}>{Object.entries(agents).map(([k,t])=><option key={k} value={k}>{t.name}</option>)}</select></label>
      <label>Test role<select value={s.role} onChange={e=>act({role:e.target.value as RoleChoice})}>{roleOptions}</select></label>
      <label>Conversation history<select value={s.id} onChange={e=>launch(sessions.find(x=>x.id===e.target.value)!)}>{sessions.map(x=><option key={x.id} value={x.id}>{x.id} / {x.state}</option>)}</select></label>
      <button onClick={()=>launch(fresh(s.agent))}>Restart</button>
      <button className="guide-link" onClick={()=>ask(true)}>Reset sessions</button>
    </div>
    {!!s.faults.length&&<p className="warning mb-3">Active conditions — {s.faults.join(', ')}</p>}
    {tab==='Playground'?<Play key={s.id} session={s} act={act} send={send} busy={false} stop={()=>{}}/>:<Activity session={s}/>}
    {reset&&<Dialog title="Reset simulated sessions?" close={()=>ask(false)}>
      <p>Remove all agent conversations and restore the synthetic starting state? Product data and evaluation reports are separate.</p>
      <footer><button onClick={()=>ask(false)}>Cancel</button><button className="danger" onClick={()=>{set([fresh()]);block(false);ask(false)}}>Reset sessions</button></footer>
    </Dialog>}
  </div>
}
