import { useRef, useState } from 'react'
import { BookOpen, ChevronRight, Lightbulb, MessageSquarePlus, Play, Send } from 'lucide-react'
import { agents } from './world'
import { builtins, type Scenario } from './scenarios'

const examples: Record<string, string> = {
  procurement: 'I need 10 Figma licenses for my team.',
  onboarding: 'Onboard Robin Moss in Engineering with a Laptop.',
  access: 'I need Analytics Viewer access for 30 days.',
  expense: 'I need to claim $240 for travel.',
  support: 'I have a billing issue.',
}

function guidance(agent: string) {
  switch (agent) {
    case 'procurement': return 'Choose a product from the catalog and tell me how many you need.'
    case 'onboarding': return 'Tell me who is joining and which department they will work in.'
    case 'access': return 'Tell me which system, role and access period you need.'
    case 'expense': return 'Describe the expense and include the amount in US dollars.'
    default: return 'Describe a billing issue, login problem or outage.'
  }
}

type Props = {
  agent: string
  choose: (agent: string) => void
  ai: boolean
  busy: boolean
  send: (text: string) => void
  stop: () => void
  custom: Scenario[]
  launch: (scenario: Scenario) => void
  draft: string
  update: (value: string) => void
}

export function StartRequest({agent,choose,ai,busy,send,stop,custom,launch,draft,update}: Props) {
  const input = useRef<HTMLTextAreaElement>(null)
  const [selected, select] = useState('')
  const template = agents[agent]
  const saved = custom.filter(c => c.agent === agent)
  const guides = builtins.filter(c => c.agent === agent)
  const active = [...saved,...guides].find(c => c.id === selected)
  function submit() {
    if (!busy && draft.trim()) send(draft.trim())
  }
  return <div className="agent-columns start-grid">
    <section className="agent-card request-start">
      <h2><MessageSquarePlus/>Write your own request</h2>
      <p>{ai ? 'Describe what you want in your own words. Browser AI reads your message on this device.' : 'Choose an agent and describe what you need in English. The agent will ask for missing details.'}</p>
      <fieldset disabled={busy}>
        <label>Agent
          <select value={agent} onChange={e => {choose(e.target.value); select('')}}>
            {['procurement','onboarding','access','expense','support'].map(k => <option key={k} value={k}>{agents[k].name} — {agents[k].description}</option>)}
          </select>
        </label>
        <label htmlFor="first-message">Your request</label>
        <div className="request-box">
          <textarea id="first-message" aria-describedby="request-tip" rows={3} maxLength={700}
            ref={input} value={draft} placeholder={'Example — '+examples[agent]}
            onChange={e => update(e.target.value)}
            onKeyDown={e => {
              if (e.key==='Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault()
                submit()
              }
            }}/>
          <div className="agent-row">
            <button className="guide-link" disabled={!!draft.trim()} onClick={() => {update(examples[agent]);input.current?.focus()}}>
              <Lightbulb/>Use example
            </button>
            <button className="primary" disabled={!draft.trim()} onClick={submit}><Send/>Send</button>
          </div>
        </div>
      </fieldset>
      {busy && <div className="agent-row mt-3"><span role="status">Reading your request…</span><button onClick={stop}>Stop</button></div>}
      <p id="request-tip">{guidance(agent)}</p>
      <details>
        <summary>What can I request?</summary>
        {Object.entries(template.options).map(([field,values]) => <p key={field}><strong>{template.fields[field]}</strong> — {values.join(', ')}</p>)}
        <p>{template.policy}</p>
      </details>
    </section>
    <section className="agent-card guided-start">
      <h2><BookOpen/>Guided scenarios</h2>
        <p>Choose an example and follow the steps. You can take over at any time.</p>
      <fieldset disabled={busy}>
        {guides.slice(0,3).map((c,i) => <button key={c.id} className="guide-choice" onClick={() => launch(c)}>
          <span className="step-number">{i+1}</span>
          <span>{c.name}<small>{c.script.length} {c.script.length===1?'step':'steps'}</small></span><ChevronRight/>
        </button>)}
        <label>All {template.name} scenarios
          <select value={active?.id ?? ''} onChange={e => select(e.target.value)}>
            <option value="">Choose a scenario</option>
            {!!saved.length && <optgroup label="Your scenarios">{saved.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>}
            <optgroup label="Built-in scenarios">{guides.map(c => <option key={c.id} value={c.id}>{c.id} — {c.name}</option>)}</optgroup>
          </select>
        </label>
        {active && <button className="mt-3" onClick={() => launch(active)}><Play/>Start walkthrough</button>}
      </fieldset>
    </section>
  </div>
}
