import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Check, CheckCheck, Search, ClipboardList, Lightbulb, ListChecks, Plus, Trash2 } from 'lucide-react'
import { itemKey, type Item } from './model'
import { blankRequirements, categories, categoryIds, filled, review, steps, storyFields,
  searchFeatures, type Assessment, type Category, type Criterion, type Requirements } from './requirements'
import { Dialog } from './Dialog'
import './spec.css'
export function SpecGuide() {
  return <div className="grid gap-3">
    <p>Search the backlog by title, item ID or imported key. Click a result or use the arrow keys and Enter to select it. Describe who needs the feature, what they want and why. Add examples and verify each one after checking the expected behavior.</p>
    <p>Mark a scenario Covered when the requirements explain that behavior. Use Missing for a known gap. Choose Not applicable when a scenario falls outside the feature. You can add a reason later.</p>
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

function FeaturePicker({items, prefix, item, select}: Pick<Props, 'items'|'prefix'|'select'> & {item: Item}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const list = useRef<HTMLUListElement>(null)
  const matches = open ? searchFeatures(items, prefix, query) : []
  const highlighted = matches[index]
  useEffect(() => {
    if (!list.current) return
    if (!index) list.current.scrollTop = 0
    else list.current.children[index]?.scrollIntoView({block:'nearest'})
  }, [index, query])
  function close() {
    setOpen(false)
    setQuery('')
    setIndex(0)
  }
  function choose(feature: Item) {
    select(feature.id)
    close()
  }
  return <div className="feature-picker">
    <label htmlFor="proof-feature">Backlog feature</label>
    <strong>{itemKey(item,prefix)} — {item.title}</strong>
    <div className="feature-search">
      <Search size={16} aria-hidden="true"/>
      <input id="proof-feature" autoComplete="off" placeholder="Search by title or ID" role="combobox"
        aria-expanded={open} aria-controls={open ? 'feature-options' : undefined} aria-autocomplete="list"
        aria-activedescendant={highlighted ? 'feature-option-'+highlighted.id : undefined}
        value={query} onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onBlur={close}
        onChange={e => {setQuery(e.target.value); setIndex(0); setOpen(true)}}
        onKeyDown={e => {
          if (e.nativeEvent.isComposing) return
          if (e.key === 'Escape') close()
          if (e.key === 'Enter' && highlighted) choose(highlighted)
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            setOpen(true)
            if (open && matches.length) setIndex((index + (e.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length)
          }
        }}/>
      {open && <div className="feature-results">
        <ul id="feature-options" ref={list} role="listbox" aria-label="Matching features">
          {matches.map((feature, i) => {
            const key = itemKey(feature,prefix)
            const imported = feature.info?.key
            return <li key={feature.id} id={'feature-option-'+feature.id} role="option"
              aria-selected={feature.id === item.id} className={index === i ? 'highlighted' : ''}
              onMouseDown={e => e.preventDefault()} onClick={() => choose(feature)}>
              <span><small>{key}{imported && imported !== key && ' / '+imported}</small>{feature.title}</span>
              {feature.id === item.id && <Check size={16} aria-hidden="true"/>}
            </li>
          })}
        </ul>
        {!matches.length && <p role="status">No matching features. Try another title or ID.</p>}
      </div>}
    </div>
  </div>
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
        <FeaturePicker items={items} prefix={prefix} item={item} select={select}/>
        <div className="feature-data">
          <div><small>Business value</small><strong>{item.value===undefined?'Not scored':item.value+'/100'}</strong></div>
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
                  <input autoComplete="off" id={'proof-'+field} value={story[field]} placeholder={{role:'User or role', goal:'Action or capability', benefit:'Expected outcome'}[field]}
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
                <textarea autoComplete="off" rows={2} id={step==='given' ? 'proof-criterion-'+index : undefined}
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
                    if (value === 'excluded') assess(id, {status:'excluded'})
                    else assess(id, value === 'covered' || value === 'missing' ? {status:value} : undefined)
                  }}>
                  <option value="">Unassessed</option><option value="covered">Covered</option>
                  <option value="missing">Missing</option><option value="excluded">Not applicable</option>
                </select>
                {entry?.status === 'excluded' && <small>{entry.reason} <button className="guide-link" onClick={() => setExclude(id)}>{entry.reason ? 'Edit reason' : 'Add reason (optional)'}</button></small>}
              </div>
            })}
          </section>
        </div>
        <div className="proof-side">
          <section className="proof-card">
            <h2>Requirements readiness</h2>
            <div className="score" aria-live="polite">
              <b>{score === null ? 'No score' : score+'%'}</b>
              <span>{covered} of {applicable} applicable</span>
            </div>
            {score !== null ? <progress aria-label="Scenario coverage" max={applicable} value={covered}/> : <p>No applicable categories. Review your selections.</p>}
            <div className="score-counts">
              <span>{result.missing} missing</span><span>{result.unassessed} unassessed</span><span>{result.excluded} excluded</span>
            </div>
            <small>Coverage alone cannot guarantee requirement quality.</small>
            <details><summary>How is this calculated?</summary>
              <p>Covered categories ÷ applicable categories × 100, rounded to the nearest whole percent. Not applicable categories are excluded with or without a reason. Missing and unassessed categories count as incomplete.</p>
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
      <form autoComplete="off" onSubmit={e => {
        e.preventDefault()
        const reason = String(new FormData(e.currentTarget).get('reason')).trim()
        assess(exclude,{status:'excluded',reason})
        setExclude(undefined)
      }}>
        <label>{categories[exclude][0]} (optional)<textarea autoComplete="off" name="reason" rows={3} placeholder="Add a note for your team" maxLength={240}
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
