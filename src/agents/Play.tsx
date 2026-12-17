import { useEffect, useRef, useState } from 'react'
import { Download, Pencil, Send, SlidersHorizontal, UserRound } from 'lucide-react'
import { Dialog } from '../Dialog'
import { agents, approved, catalog, choices, company, delegate, departments, finance, money, operator, records, requester, roles, type Role } from './world'
import { examine, terminal, type Event, type Session } from './engine'
import { download } from './storage'

export function Activity({session:s}:{session:Session}){
  const [filter,set]=useState('')
  return <section className="agent-card">
    <div className="agent-row"><h2>Activity log</h2><button className="compact" onClick={()=>download(s.id,s)}><Download/>Export session JSON</button></div>
    <input type="search" aria-label="Filter operations" placeholder="Filter by operation, result, role or provider" value={filter} onChange={e=>set(e.target.value)}/>
    {!s.log.length && <p>Start a conversation to see business checks and decisions.</p>}
    {s.log.filter(e=>JSON.stringify(e).toLowerCase().includes(filter.toLowerCase())).map((e,i)=><details key={i}>
      <summary>{new Date(e.time).toLocaleTimeString('en-US')} — {e.operation}() — {e.status}</summary>
      <p>{e.role} / {e.provider}</p><p>Input — {e.input}</p><p>Result — {e.result}</p><p>Rule — {e.rule}</p>
    </details>)}
  </section>
}

export function Controls({session:s,act}:{session:Session;act:(event:Event)=>void}){
  const t=agents[s.agent]
  return <section className="agent-card">
    <h2><SlidersHorizontal/>Simulation controls</h2>
    <small>Test conditions apply to the next interaction. Policy changes require fresh confirmation.</small>
    <div className="faults">{choices(s.agent).map(f=><label key={f}><input type="checkbox" checked={s.faults.includes(f)} onChange={e=>act({faults:e.target.checked?[...s.faults,f]:s.faults.filter(x=>x!==f)})}/> {f}</label>)}</div>
    <button className="compact" disabled={!s.faults.length} onClick={()=>act({faults:[]})}>Clear conditions</button>
    <details><summary>Business rules</summary>
      <form key={JSON.stringify(s.rules)} onSubmit={e=>{
        e.preventDefault()
        const rules={...s.rules}
        for(const [k,v] of new FormData(e.currentTarget)) rules[k as keyof typeof rules]=Number(v)
        act({rules})
      }}>
        {Object.entries(s.rules).map(([k,v])=><label key={k}>{{threshold:'Purchase approval above ($)',receipt:'Receipt required above ($)',limit:'Expense limit ($)',duration:'Maximum access days'}[k]}
          <input required type="number" min="1" max="1000000" name={k} defaultValue={v}/></label>)}
        <button className="compact">Apply policy</button>
      </form>
    </details>
    <details><summary>Agent and company directory</summary>
      <p><strong>{company} / Synthetic data</strong></p><p>{t.objective} {t.policy}</p>
      <p>Request fields — {Object.values(t.fields).join(', ')}.</p>
      <p>Supported requests — {t.sample} You can also change the request, review policy, check status or ask for help.</p>
      <p>Employee submits and confirms. Reviewers decide assigned requests. Ask for human help to transfer a blocked request to an operator.</p>
      <p>Completion requires {t.actions.join(' and ')}. Try status, policy, submit, confirm, retry, cancel or human help.</p>
      <p>{requester} requests work. {delegate} is the delegated manager. {finance} reviews expenses.</p>
      {departments.map(d=><p key={d.name}>{d.name} ({d.center}) — {d.manager}, {money(d.budget)}</p>)}
      {catalog.map(p=><p key={p.name}>{p.name} — {money(p.price)} / {p.vendor} ({approved.includes(p.vendor)?'Approved':'Unapproved'})</p>)}
      {records.map(r=><p key={r.id}>{r.id} — {r.title} ({r.state})</p>)}
    </details>
  </section>
}

export function Play({session:s,act,send,busy,stop}:{session:Session;act:(event:Event)=>void;send:(text:string)=>void;busy:boolean;stop:()=>void}){
  const [draft,setDraft]=useState('')
  const [dialog,open]=useState('')
  const feed=useRef<HTMLDivElement>(null)
  useEffect(()=>{if(feed.current) feed.current.scrollTop=feed.current.scrollHeight},[s.messages.length])
  const t=agents[s.agent]
  const info=examine(s)
  const reviewer=s.state==='Awaiting approval' && s.role===info.approval
  const support=s.state==='Escalated'&&s.role===operator
  const actions:string[]=[]
  if(!terminal(s)){
    if(reviewer) {
      actions.push('Approve')
      if(s.role==='Manager'&&s.faults.includes('Delegated approver available')&&!s.delegated)actions.push('Delegate')
    }
    if(support) actions.push('Resolve','Return to agent','Cancel')
    if(s.role==='Employee'&&s.state!=='Escalated'){
      if(s.state==='Awaiting confirmation') actions.push('Confirm')
      else if(s.state==='Failed'||s.state==='Partially completed') actions.push('Retry')
      else if(!s.confirmed) {
        if(!Object.keys(s.fields).length) actions.push(t.sample)
        if(info.pending) actions.push(...(t.options[info.pending]??[]))
        else actions.push('Submit')
      }
      if(s.agent==='procurement') actions.push('How much will that cost?','Cheaper option')
      actions.push('Cancel')
    }
    if(!support) actions.push('Human help')
  }
  actions.push('Status','Policy')
  const close=()=>open('')
  return <div className="agent-columns">
    <div className="agent-stack">
      <section className="agent-card">
        <div className="agent-row"><h2>{t.name} Agent</h2><span className="badge">{s.state}</span></div>
        <div className="agent-feed" ref={feed} role="log" aria-label="Conversation">
          {s.messages.map((m,i)=><div key={i} className={m.source==='User'?'outgoing':m.source==='System notification'?'notice':''}>
            <small>{m.source==='User'?m.role:m.source}{m.model?' / '+m.model:''}</small>{m.text}
          </div>)}
        </div>
        <div className="agent-buttons">{actions.map(a=><button key={a} disabled={busy} className="compact" onClick={()=>send(a)}>{a}</button>)}
          {(reviewer||support)&&['Reject','Request information','Return for revision'].map(a=><button key={a} className="compact" disabled={busy} onClick={()=>open(a)}>{a}</button>)}
        </div>
        <form className="compose" onSubmit={e=>{e.preventDefault();if(!busy&&draft.trim()){send(draft.trim());setDraft('')}}}>
          <input aria-label="Message" value={draft} maxLength={700} onChange={e=>setDraft(e.target.value)} placeholder="Describe a synthetic request…"/>
          {busy?<button type="button" onClick={stop}>Stop</button>:<button className="primary" disabled={!draft.trim()}><Send/>Send</button>}
        </form>
        <small aria-live="polite">{busy?'Processing…':s.log.length?'Last operation — '+[...s.log].reverse().find(e=>e.operation!=='transition')?.operation+'()':'Only use fictional information.'}</small>
      </section>
      <details className="agent-card"><summary>Inspect activity ({s.log.length})</summary><Activity session={s}/></details>
    </div>
    <div className="agent-stack">
      <section className="agent-card">
        <div className="agent-row"><h2>{s.id}</h2><button className="compact" disabled={busy||terminal(s)||!!s.done.length} onClick={()=>open('Edit request')}><Pencil/>Edit details</button></div>
        <small>Requested by {requester}</small>
        <dl>{Object.entries(t.fields).map(([k,v])=><div key={k}><dt>{v}</dt><dd>{s.fields[k]||'Needed'}</dd></div>)}
          {info.product&&<div><dt>Vendor</dt><dd>{info.product.vendor}</dd></div>}
          {info.total!==undefined&&<div><dt>Requested amount</dt><dd>{money(info.total)}</dd></div>}
          {info.budget!==undefined&&<div><dt>{info.dept?.center} budget</dt><dd>{money(info.budget)}</dd></div>}
          <div><dt>Reviewer</dt><dd>{info.approval?(s.delegated?delegate:info.assigned)+' / '+info.approval:'None required yet'}</dd></div>
        </dl>
        <p>{info.policy}</p>
        <small>Completed steps — {s.done.join(', ')||'None'}</small>
        {!terminal(s)&&<small>Pending — {info.tasks.filter(task=>!s.done.includes(task)).join(', ')}</small>}
        <details><summary>Approval history</summary>
          {s.log.filter(e=>/approv|reject|revision/i.test(e.operation)).map((e,i)=><p key={i}>{e.time} {e.role} / {e.operation} — {e.result}</p>)}
        </details>
      </section>
      {s.handoff&&<section className="agent-card">
        <h2><UserRound/>Human handoff</h2><small>{s.id} / {s.handoff.time}</small>
        <p>{s.handoff.reason}</p><p>Original request — {s.messages.find(m=>m.source==='User')?.text}</p>
        <p>From {s.handoff.previous} — {s.handoff.summary}</p><p>{s.handoff.policy}</p>
        <p>Collected — {Object.values(s.handoff.collected).join(', ')||'Nothing yet'}</p>
        <p>Pending at transfer — {s.handoff.pending.join(', ')}</p>
        <p>Review details and active conditions. Correct the request or ask for more information before returning it to the agent.</p>
      </section>}
      <fieldset disabled={busy}><Controls session={s} act={act}/></fieldset>
    </div>
    {dialog&&<Dialog title={dialog} close={close}><form onSubmit={e=>{
      e.preventDefault()
      const fields=Object.fromEntries(new FormData(e.currentTarget)) as Record<string,string>
      if(dialog==='Edit request') act({edit:fields})
      else act({text:dialog+': '+fields.note})
      close()
    }}>
      {dialog==='Edit request'?Object.entries(t.fields).map(([key,title])=><label key={key}>{title}
        {t.options[key]?<select name={key} defaultValue={s.fields[key]??''}><option value="">Choose…</option>{t.options[key].map(o=><option key={o}>{o}</option>)}</select>:
          <input name={key} defaultValue={s.fields[key]} maxLength={240}/>}</label>):<label>Reason or question<input required pattern=".*\S.*" name="note" maxLength={240}/></label>}
      <footer><button type="button" onClick={close}>Cancel</button><button className="primary">{dialog==='Edit request'?'Save details':dialog}</button></footer>
    </form></Dialog>}
  </div>
}
export const roleOptions=roles.map(r=><option key={r}>{r}</option>)
export type RoleChoice=Role

