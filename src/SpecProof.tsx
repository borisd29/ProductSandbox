import { useEffect, useState } from 'react'
import { readArchive } from './agents/archive'
import { ArrowLeft, CheckCheck, ChevronDown, ClipboardList, Lightbulb, ListChecks, Plus, Trash2 } from 'lucide-react'
import { itemKey, type Item } from './model'
import { blankRequirements, categories, categoryIds, filled, review, steps, storyFields,
  type Assessment, type Category, type Criterion, type Requirements } from './requirements'
import { Dialog } from './Dialog'
import './spec.css'
import { readLocal } from './agents/storage'
import type { Report } from './agents/scenarios'

function Related({item}:{item:Item}) {
  const [reports,setReports]=useState(()=>readLocal<Report[]>('reports',[],Array.isArray).value)
  useEffect(()=>{
    let active=true
    readArchive().then(list=>{if(active)setReports(old=>[...list,...old])}).catch(()=>{})
    return ()=>{active=false}
  },[])
  const links=reports.flatMap(r=>Array.isArray(r?.results)?r.results.filter(x=>x?.config?.feature===item.id):[]).slice(0,5)
  if(!links.length)return null
  return <section className="proof-card"><h2>Agent evaluations</h2>
    {links.map((r,i)=><p key={i}>{r.passed?'Pass':'Fail'} — {String(r.config.name)}. {String(r.actual)}
      {r.config.criterion?' / '+(item.spec?.criteria.find(a=>a.id===r.config.criterion)?.then||'Criterion unavailable'):''}</p>)}
    <small>Latest linked simulation tests. Review examples in Evaluation Lab.</small>
  </section>
}

export function SpecGuide() {
  return <div className="grid gap-3">
    <p>Choose a feature from the shared backlog. Describe who needs it, what they want and why. Add examples and verify each one after checking the expected behavior.</p>
    <p>Mark a scenario Covered when the requirements explain that behavior. Use Missing for a known gap. Choose Not applicable only when the scenario falls outside the feature and record why.</p>
    <p>The score measures checklist coverage only. ScopeShift also warns about incomplete stories, missing or unverified criteria and unscored features. Warnings never block selection.</p>
  </div>
}

type Props = {
  items: Item[]
  prefix: string
  item: Item | undefined
  select: (id: number) => void
  save: (spec: Requirements) => void
  back: () => void
}

export function SpecProof({items, prefix, item, select, save, back}: Props) {
  const [exclude, setExclude] = useState<Category>()
  const [remove, setRemove] = useState<number>()
  const spec = item?.spec ?? blankRequirements()
  const {story, criteria, coverage} = spec
  const result = review(spec)
  const {score, applicable, covered, tips} = result
  function assess(id: Category, assessment?: Assessment) {
    save({...spec, coverage: {...coverage, [id]: assessment}})
  }
  function changeCriterion(index: number, patch: Partial<Criterion>) {
    save({...spec, criteria: criteria.map((c,i) => i === index ? {...c, ...patch} : c)})
  }
  function jump(id: string) {
    const target = document.getElementById('proof-' + id)
    target?.scrollIntoView({block:'center'})
    target?.focus({preventScroll:true})
  }
  const previous = exclude && coverage[exclude]
  return <div className="proof">
    <div className="heading flex justify-between items-center flex-wrap gap-4">
      <div><h1>SpecProof</h1><p>Find gaps in your requirements before planning a release.</p></div>
      <button onClick={back}><ArrowLeft/>Back to ScopeShift</button>
    </div>
    {!item ? <section className="proof-card"><h2>No backlog items yet</h2><p>Add a feature in ScopeShift to start reviewing its requirements.</p></section> : <>
      <section className="proof-card feature-summary">
        <div className="feature-picker"><label htmlFor="proof-feature">Backlog feature</label>
          <div className="selector">
          <span>{itemKey(item,prefix)} — {item.title}</span><ChevronDown size={16}/>
          <select id="proof-feature" value={item.id} onChange={e => select(Number(e.target.value))}>
            {items.map(i => <option key={i.id} value={i.id}>{itemKey(i,prefix)} — {i.title}</option>)}
          </select>
          </div>
        </div>
        <div className="feature-data">
          <div><small>Business value</small><strong>{item.value}/100</strong></div>
          <div><small>Story points</small><strong>{item.points ?? 'Unestimated'}</strong></div>
          <div><small>Priority</small><span className={'priority ' + item.priority}><i/>{item.priority}</span></div>
        </div>
      </section>
      <div className="proof-grid">
        <div className="proof-editor">
          <section className="proof-card">
            <h2><ClipboardList/>User story</h2>
            <div className="story-fields">
              {(Object.keys(storyFields) as (keyof typeof storyFields)[]).map(field =>
                <label key={field}>{storyFields[field]}
                  <input id={'proof-'+field} value={story[field]} placeholder={{role:'User or role', goal:'Action or capability', benefit:'Expected outcome'}[field]}
                    onChange={e => save({...spec, story:{...story, [field]:e.target.value}})}/>
                </label>)}
            </div>
          </section>
          <section className="proof-card" id="proof-criteria" tabIndex={-1}>
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h2><CheckCheck/>Acceptance criteria</h2>
              <button className="compact primary" onClick={() => {
                save({...spec, criteria:[...criteria, {id:crypto.randomUUID?.()??String(Date.now()),given:'', when:'', then:'', verified:false}]})
                requestAnimationFrame(() => jump('criterion-' + criteria.length))
              }}><Plus/>Add criterion</button>
            </div>
            {!criteria.length && <p className="mt-4">Add an example of a starting condition, a user action and an observable result.</p>}
            {criteria.map((criterion,index) => <fieldset className="criterion" key={index}>
              <legend className="sr-only">Criterion {index+1}</legend>
              <div className="flex items-center gap-3">
                <strong>Criterion {index+1}</strong>
                <label className="ml-auto flex items-center gap-2"><input type="checkbox" checked={criterion.verified} disabled={!filled(criterion)}
                  onChange={e => changeCriterion(index,{verified:e.target.checked})}/> Verified</label>
                <button className="icon" aria-label={'Delete criterion '+(index+1)} onClick={() => setRemove(index)}><Trash2/></button>
              </div>
              {steps.map(step => <label key={step}>{step[0].toUpperCase()+step.slice(1)}
                <textarea rows={2} id={step==='given' ? 'proof-criterion-'+index : undefined}
                  value={criterion[step]} placeholder={{given:'Starting condition',when:'User action',then:'Expected result'}[step]}
                  onChange={e => changeCriterion(index,{[step]:e.target.value, verified:false})}/>
              </label>)}
              {!filled(criterion) && <small>Complete all three fields to verify this criterion.</small>}
            </fieldset>)}
            {!!criteria.length && <small className="mt-3">Editing a criterion clears its verification.</small>}
          </section>
          <section className="proof-card" id="proof-checklist" tabIndex={-1}>
            <h2><ListChecks/>Scenario coverage</h2>
            <p className="mt-2 mb-4">Assess each situation against the written requirements.</p>
            <small className="mb-3">{score === null ? 'No applicable categories' : covered+' of '+applicable+' applicable categories covered ('+score+'%)'}</small>
            {categoryIds.map(id => {
              const entry = coverage[id]
              return <div key={id} className="assessment">
                <label htmlFor={'proof-'+id}>{categories[id][0]}</label>
                <select id={'proof-'+id} value={entry?.status ?? ''} className={entry?.status}
                  onChange={e => {
                    const value = e.target.value
                    if (value === 'excluded') setExclude(id)
                    else assess(id, value === 'covered' || value === 'missing' ? {status:value} : undefined)
                  }}>
                  <option value="">Unassessed</option><option value="covered">Covered</option>
                  <option value="missing">Missing</option><option value="excluded">Not applicable</option>
                </select>
                {entry?.status === 'excluded' && <small>{entry.reason} <button className="guide-link" onClick={() => setExclude(id)}>Edit reason</button></small>}
              </div>
            })}
          </section>
        </div>
        <div className="proof-side">
          <Related key={item.id} item={item}/>
          <section className="proof-card">
            <h2>Requirements readiness</h2>
            <div className="score" aria-live="polite">
              <b>{score === null ? 'No score' : score+'%'}</b>
              <span>{covered} of {applicable} applicable</span>
            </div>
            {score !== null ? <progress aria-label="Scenario coverage" max={applicable} value={covered}/> : <p>No applicable categories. Review the reasons for exclusion.</p>}
            <div className="score-counts">
              <span>{result.missing} missing</span><span>{result.unassessed} unassessed</span><span>{result.excluded} excluded</span>
            </div>
            <small>Coverage alone cannot guarantee requirement quality.</small>
            <details><summary>How is this calculated?</summary>
              <p>Covered categories ÷ applicable categories × 100, rounded to the nearest whole percent. Only justified exclusions leave the denominator. Missing and unassessed categories count as incomplete.</p>
              <p>Story fields and verified criteria are checked separately for release warnings. They do not affect the percentage.</p>
            </details>
          </section>
          <section className="proof-card">
            <h2><Lightbulb/>Recommendations</h2>
            {!tips.length ? <p className="mt-3">All checks are complete. Review the examples with your team before committing.</p> :
              <><small className="mt-2">Select a suggestion to review the related field.</small>
                <div className="tips">{tips.map(tip => <button key={tip.target} onClick={() => jump(tip.target)}>{tip.text}</button>)}</div></>}
          </section>
        </div>
      </div>
    </>}
    {exclude && <Dialog title="Why is this not applicable?" close={() => setExclude(undefined)}>
      <form onSubmit={e => {
        e.preventDefault()
        const reason = String(new FormData(e.currentTarget).get('reason')).trim()
        if (!reason) return
        assess(exclude,{status:'excluded',reason})
        setExclude(undefined)
      }}>
        <label>{categories[exclude][0]}<input name="reason" placeholder="Give a short reason" required pattern=".*\S.*" maxLength={240}
          defaultValue={previous?.status === 'excluded' ? previous.reason : ''}/></label>
        <footer><button type="button" onClick={() => setExclude(undefined)}>Cancel</button><button className="primary">Save reason</button></footer>
      </form>
    </Dialog>}
    {remove !== undefined && <Dialog title={'Delete criterion '+(remove+1)+'?'} close={() => setRemove(undefined)}>
      <p>This will remove the example and its verification.</p>
      <footer><button onClick={() => setRemove(undefined)}>Cancel</button><button className="danger" onClick={() => {
        save({...spec, criteria:criteria.filter((_,i) => i !== remove)})
        setRemove(undefined)
      }}>Delete criterion</button></footer>
    </Dialog>}
  </div>
}
