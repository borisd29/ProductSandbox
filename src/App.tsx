import { lazy, Suspense, useEffect, useState, type FormEvent } from 'react'
const Agents = lazy(()=>import('./agents/Agents'))
import { Box, BookOpen, Calculator, Check, ChevronDown, ChevronRight, CircleCheck,
  CircleHelp, FileCheck2, GitCompare, Layers, ListChecks, Menu, Pencil,
  Plus, RotateCcw, Search, ShieldCheck, SlidersHorizontal, Trash2, TriangleAlert,
  Users, Workflow, Gem, ListFilter, LockKeyhole, PanelLeft, Hash } from 'lucide-react'
import { backlogValue, valueShare, itemKey, uniqueKeys, nextItemId } from './model'
import { capacityStatus, effortDifference, effortLabel, estimate, formatEffort, inputLimits, restoreWorkspace,
  timeInHours, units, valuePoints, demo, formatUsage, priorities, removeItem, summarize, withCapacity,
  type Unit, type Item, type Scenario } from './model'
import { CapacityFields } from './CapacityFields'
import { Dialog } from './Dialog'
import { SpecProof, SpecGuide } from './SpecProof'
import { needsReview, review, seedExamples } from './requirements'
import { GuideSection, QuickGuide, type Topic } from './Guide'

const key = 'productsandbox.scopeshift.v1'
function load() {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return { data: {...demo, items: initializeItems(demo.items)}, blocked: false }
    const data = restoreWorkspace(JSON.parse(raw))
    if (data) return { data: {...data, items: initializeItems(data.items)}, blocked: false }
  } catch { /* Leave unreadable storage untouched. */ }
  return { data: demo, blocked: true }
}

function initializeItems(items:Item[]) {
  return seedExamples(items).map(i=>!i.spec?i:{...i,spec:{...i.spec,criteria:i.spec.criteria.map((c,index)=>({...c,id:c.id??i.id+'-'+index}))}})
}

function Gauge({ percent }: { percent: number }) {
  return <div className="gauge" aria-hidden="true">
    <div style={{ width: Math.min(percent, 100) + '%' }} className={percent > 100 ? 'danger' : ''}/>
  </div>
}

type Modal = 'new' | 'settings' | 'compare' | 'item' | 'remove' | 'reset' | 'help' | 'deleteScenario' | 'keys'
const future = [
  [Users, 'RoleView'],
  [ShieldCheck, 'PolicyPatch'], [BookOpen, 'Decision Log'],
] as const

export default function App() {
  const [initial] = useState(load)
  const [data, setData] = useState(initial.data)
  const [blocked, setBlocked] = useState(initial.blocked)
  const [failed, setFailed] = useState(false)
  const [modal, show] = useState<Modal>()
  const [topic, setTopic] = useState<Topic>()
  const [editing, edit] = useState<Item>()
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('All items')
  const [menu, setMenu] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const { scenarios, items, active } = data
  const scenario = scenarios[active]
  const [proof, setProof] = useState(false)
  const [agentPage, setAgentPage] = useState(false)
  const [featureId, setFeatureId] = useState<number>()
  const [lastIncluded, setLastIncluded] = useState<number>()
  const feature = items.find(i => i.id === featureId) ?? items[0]
  const gaps = needsReview(items, scenario.scope)
  function navigate(toProof: boolean, id?: number) {
    setAgentPage(false)
    if (id !== undefined) setFeatureId(id)
    setProof(toProof)
    setMenu(false)
    window.scrollTo(0,0)
  }
  const stats = summarize(items, scenario)
  const totalValue = backlogValue(items)
  const prefix = data.prefix ?? 'PS'
  const draftId = editing?.id ?? nextItemId(data)
  const automaticKey = itemKey({id: draftId}, prefix)
  const { unit, missing } = stats
  const unitName = units[unit].toLowerCase()
  const estimateTopic = unit === 'points' ? 'points' : 'time'
  const saved = !blocked && !failed
  useEffect(() => {
    if (blocked) return
    try {
      localStorage.setItem(key, JSON.stringify(data))
      setFailed(false)
    } catch { setFailed(true) }
  }, [data, blocked])

  function update(patch: Partial<Scenario>) {
    setData({ ...data, scenarios: scenarios.map((s, i) => i === active ? { ...s, ...patch } : s) })
  }
  function toggle(id: number) {
    const ids = new Set(scenario.scope)
    setLastIncluded(ids.has(id) ? undefined : id)
    if (ids.has(id)) ids.delete(id)
    else ids.add(id)
    update({ scope: [...ids] })
  }
  function clearFilters() { setSearch(''); setFilter('All items') }
  function close() { show(undefined) }
  function openItem(item?: Item) { edit(item); show('item') }
  function guide(first?: Topic) {
    setTopic(first)
    setMenu(false)
    show('help')
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const name = String(form.get('name')).trim()
    function keyError() {
      const input = e.currentTarget.elements.namedItem('identifier') as HTMLInputElement
      input.setCustomValidity('This would create duplicate item IDs. Choose a different ID or prefix.')
      input.reportValidity()
    }
    if (modal === 'keys') {
      const next = String(form.get('identifier')).toUpperCase()
      if (!uniqueKeys(items, next)) return keyError()
      setData({...data, prefix: next})
      clearFilters()
    } else if (modal === 'item') {
      const identifier = String(form.get('identifier')).toUpperCase()
      const customKey = identifier && identifier !== automaticKey ? identifier : undefined
      if (items.some(i => i.id !== draftId && itemKey(i, prefix) === (customKey ?? automaticKey))) return keyError()
      const amount = Number(form.get('estimate'))
      const item: Item = { ...editing, id: draftId, customKey, title: name,
        ...(unit === 'points' ? { points: amount } : { hours: timeInHours(amount, unit) }),
        value: Number(form.get('value')),
        priority: form.get('priority') as Item['priority'] }
      if (editing) setData({ ...data, items: items.map(i => i.id === item.id ? item : i) })
      else {
        const scope = form.has('include') ? [...scenario.scope, item.id] : scenario.scope
        setData({ ...data, items: [item, ...items], nextId: data.nextId + 1,
          scenarios: scenarios.map((s,i) => i === active ? { ...s, scope } : s) })
      }
      clearFilters()
    } else {
      const field = e.currentTarget.elements.namedItem('name') as HTMLInputElement
      if (scenarios.some((s,i) => (modal === 'new' || active !== i) && s.name.toLowerCase() === name.toLowerCase())) {
        field.setCustomValidity('Choose a unique scenario name.')
        field.reportValidity()
        return
      }
      const plan = withCapacity(scenario, form.get('unit') as Unit, Number(form.get('capacity')))
      if (modal === 'new') {
        const scope = form.has('copy') ? [...scenario.scope] : []
        setData({ ...data, active: scenarios.length, scenarios: [...scenarios, { ...plan, name, scope }] })
        clearFilters()
      } else update({ ...plan, name })
    }
    close()
  }
  const visible = items.filter(i => {
    const included = scenario.scope.includes(i.id)
    return (itemKey(i, prefix) + ' ' + i.title).toLowerCase().includes(search.trim().toLowerCase()) &&
      (filter === 'All items' || filter === i.priority || (filter === 'In scope' && included) ||
        (filter === 'Out of scope' && !included))
  })
  const actions = (label: string, run?: () => void, danger = false) =>
    <footer><button type="button" onClick={close}>Cancel</button>
      <button className={danger ? 'danger' : 'primary'} type={run ? 'button' : 'submit'} onClick={run}>{label}</button></footer>

  return <div className={collapsed ? 'shell collapsed' : 'shell'}>
    {menu && <button className="scrim" aria-label="Close menu" onClick={() => setMenu(false)} />}
    <aside className={menu ? 'open' : ''}>
      <div className="brand"><span><Box size={23} strokeWidth={2.2}/></span>ProductSandbox</div>
      <nav>
        <div className="eyebrow">Workspace</div>
        <button className={'navlink' + (!proof&&!agentPage ? ' current' : '')} aria-current={!proof&&!agentPage ? 'page' : undefined} onClick={() => navigate(false)}><Layers/> ScopeShift</button>
        <button className={'navlink' + (agentPage?' current':'')} aria-current={agentPage?'page':undefined} onClick={()=>{navigate(false);setAgentPage(true)}}><Workflow/> Agent Scenarios</button>
        <button className={'navlink' + (proof ? ' current' : '')} aria-current={proof ? 'page' : undefined} onClick={() => navigate(true)}><FileCheck2/> SpecProof</button>
        <div className="eyebrow mt-8">Coming soon</div>
        {future.map(([Icon, name]) => <div key={name} className="navlink"><Icon/>{name}<LockKeyhole className="ml-auto" size={13}/></div>)}
      </nav>
      <div className="mt-auto p-4">
        <button className="navlink" onClick={() => guide()}><CircleHelp/>Quick guide</button>
        <button className="navlink" onClick={() => {setMenu(false); show('reset')}}><RotateCcw/>Reset demo data</button>
      </div>
      <div className="profile flex items-center gap-3"><span>PO</span><div><strong>Product Owner</strong><small>Local workspace</small></div></div>
    </aside>
    <div className="workspace">
      <header>
        <button className="icon desktop" aria-label="Toggle sidebar" onClick={() => setCollapsed(!collapsed)}><PanelLeft/></button>
        <button className="icon mobile" aria-label="Open menu" onClick={() => setMenu(true)}><Menu/></button>
        <span className="breadcrumb">Workspace <ChevronRight size={14}/></span><strong>{agentPage?'Agent Scenarios':proof ? 'SpecProof' : 'ScopeShift'}</strong>
        <div className="ml-auto flex items-center gap-2 text-xs">
          {saved ? <><CircleCheck size={16} color="#078360"/>Saved locally</> : <><TriangleAlert/>Unsaved changes</>}
        </div>
      </header>
      <main>
        {!saved && <p className="warning mb-4">Local storage is unavailable or unreadable. Changes are temporary. Enable storage or reset demo data to retry.</p>}
        {agentPage ? <Suspense fallback={<p>Loading workspace…</p>}><Agents data={data} change={setData} navigate={navigate}/></Suspense> : proof ? <SpecProof items={items} prefix={prefix} item={feature} select={setFeatureId} back={() => navigate(false)}
          save={spec => setData({...data, items: items.map(i => i.id === feature.id ? {...i, spec} : i)})}/> : <>
        <div className="heading flex justify-between items-center flex-wrap gap-4">
          <div><h1>ScopeShift</h1><p>Plan release scope and see how it fits your team’s capacity.</p></div>
          <div className="flex gap-2.5 flex-wrap">
            <button onClick={() => show('compare')}><GitCompare/>Compare scenarios</button>
            <button className="primary" onClick={() => show('new')}><Plus/>New scenario</button>
          </div>
        </div>
        <section className="summary">
          <div className="flex justify-between items-center flex-wrap gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="tile blue"><Layers/></span>
              <div className="min-w-0"><small>Active scenario</small>
                <div className="selector"><strong>{scenario.name}</strong><ChevronDown size={16}/>
                  <select aria-label="Active scenario" value={active} onChange={e => setData({ ...data, active: +e.target.value })}>
                    {scenarios.map((s,i) => <option key={i} value={i}>{s.name}</option>)}
                  </select>
                </div>
              </div>
            </div>
            <div className="flex items-center flex-wrap gap-3">
              <button className="guide-link" onClick={() => guide('scenarios')}><CircleHelp/>Scenario guide</button>
              <button className="compact" onClick={() => show('settings')}><SlidersHorizontal/>Scenario settings</button>
            </div>
          </div>
          <div className="metrics" aria-live="polite">
            <div>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <strong>Team capacity</strong>
                <span className={stats.overloaded ? 'badge over' : missing.length ? 'badge pending' : 'badge'}>
                  {stats.overloaded || missing.length ? <TriangleAlert size={14}/> : <Check size={14}/>}{capacityStatus(stats)}
                </span>
              </div>
              <div className="flex flex-wrap items-baseline gap-2 my-2"><b>{stats.effort}</b><span>/ {formatEffort(stats.capacity, unit)}</span>
                <strong className="ml-auto">{missing.length ? 'Partial estimate' : formatUsage(stats.percent) + ' used'}</strong></div>
              <Gauge percent={stats.percent}/>
            </div>
            <div><span className="metricLabel"><ListChecks/>In scope</span><div><b>{stats.count}</b> / {items.length} items</div></div>
            <div><span className="metricLabel"><Gem/>Business value</span>
              <div><b>{valueShare(stats.value, totalValue)}</b> {totalValue ? 'of backlog' : 'No items'}</div>
              <button className="guide-link" onClick={() => guide('coverage')}>See value breakdown</button>
            </div>
          </div>
          {stats.overloaded && <p className="warning mt-5" role="alert">Release overloaded. Remove at least {formatEffort(-stats.remaining, unit)} or increase team capacity in Scenario settings.</p>}
          {missing.length > 0 && <div className="missing-notice" role="status">
            <p>{missing.length} selected {missing.length === 1 ? 'item needs' : 'items need'} an estimate in {unitName}. The chart shows only estimated work.</p>
            <button className="compact" onClick={() => openItem(missing[0])}>Estimate {itemKey(missing[0], prefix)}</button>
          </div>}
          {!!gaps.length && <details className="release-check">
            <summary><span role="status">{gaps.length} selected {gaps.length === 1 ? 'feature needs' : 'features need'} requirements review. You can proceed.</span></summary>
            {gaps.map(i => <button key={i.id} onClick={() => navigate(true,i.id)}>{itemKey(i,prefix)} — {i.title}</button>)}
          </details>}
          <div className="guide-links">
            <button className="guide-link" onClick={() => guide(estimateTopic)}><CircleHelp/>How to estimate {unitName}</button>
            <button className="guide-link" onClick={() => guide('value')}>How to score value</button>
            <button className="guide-link ml-auto" onClick={() => guide('math')}><Calculator/>View calculations</button>
          </div>
        </section>

        <section className="backlog">
          <div className="toolbar flex items-center gap-2.5 flex-wrap">
            <h2>Product backlog</h2><span className="count">{items.length}</span>
            <button className="guide-link" onClick={() => show('keys')}><Hash/>Item IDs</button>
            <label className="search"><Search/><input type="search" aria-label="Search backlog" placeholder="Search items..." value={search} onChange={e => setSearch(e.target.value)}/></label>
            <div className="selector compact control"><ListFilter/>{filter === 'All items' ? 'Filter' : filter}
              <select aria-label="Filter backlog" value={filter} onChange={e => setFilter(e.target.value)}>
                {['All items','In scope','Out of scope',...priorities].map(v => <option key={v}>{v}</option>)}
              </select>
            </div>
            <button className="compact primary" onClick={() => openItem()}><Plus/>Add item</button>
          </div>
          <div className="overflow-x-auto">
            <table><thead><tr><th>Scope</th><th>Backlog item</th><th>Priority</th><th>{units[unit]}</th><th>Business value</th><th>Readiness</th><th aria-label="Edit"/></tr></thead>
              <tbody>{visible.map(i => {
                const selected = scenario.scope.includes(i.id)
                const open = () => openItem(i)
                const amount = estimate(i, unit)
                const readiness = review(i.spec)
                const label = readiness.score === null ? 'No score' : readiness.score + '%'
                return <tr key={i.id}>
                  <td><input type="checkbox" checked={selected} onChange={() => toggle(i.id)} aria-label={'Include ' + i.title}/></td>
                  <td><button className="item" onClick={open}><small>{itemKey(i, prefix)}</small>{i.title}</button></td>
                  <td><span className={'priority ' + i.priority}><i/>{i.priority}</span></td>
                  <td>{amount === undefined
                    ? <button className="guide-link" aria-label={'Estimate ' + i.title} onClick={open}>Estimate</button>
                    : <><span className="points">{amount}</span><span className="point-unit"> {effortLabel(unit, amount)}</span></>}</td>
                  <td><div className="value">{i.value}<span><i style={{width: i.value + '%'}}/></span></div></td>
                  <td className="proof-cell"><button className={'readiness' + (readiness.complete ? ' done' : '')}
                    title={readiness.complete ? 'Open SpecProof' : 'Requirements review needed'}
                    aria-label={'Review requirements for ' + i.title + ', ' + label + (readiness.complete ? '' : ', incomplete')}
                    onClick={() => navigate(true,i.id)}>
                    {readiness.complete ? <CircleCheck/> : <TriangleAlert/>}{label}</button>
                    {selected && lastIncluded === i.id && !readiness.complete && <small role="status" className="text-amber-800">Included with gaps</small>}
                  </td>
                  <td><button className="icon" aria-label={'Edit ' + i.title} onClick={open}><Pencil size={15}/></button></td>
                </tr>
              })}</tbody>
            </table>
          </div>
          {!visible.length && <div className="p-8 text-center">{items.length ? <>No matching items. <button onClick={clearFilters}>Clear filters</button></> : 'Your backlog is empty. Add an item to start planning.'}</div>}
        </section>
        </>}
      </main>
    </div>
    {(modal === 'new' || modal === 'settings') && <Dialog title={modal === 'new' ? 'New scenario' : 'Scenario settings'} close={close}>
      <form onSubmit={submit}>
        <label>Scenario name<input required pattern=".*\S.*" name="name" maxLength={50} defaultValue={modal === 'new' ? '' : scenario.name} onInput={e => e.currentTarget.setCustomValidity('')}/></label>
        <CapacityFields scenario={scenario}/>
        {modal === 'new' ? <label><input type="checkbox" name="copy" defaultChecked/> Copy scope from {scenario.name}</label> :
          scenarios.length > 1 && <button type="button" className="remove" onClick={() => show('deleteScenario')}><Trash2/>Delete scenario</button>}
        {actions(modal === 'new' ? 'Create scenario' : 'Save changes')}
      </form>
    </Dialog>}
    {modal === 'keys' && <Dialog title="Backlog item IDs" close={close}>
      <form onSubmit={submit}>
        <p>Each item has a unique ID for search and discussion. In PS-101, PS stands for ProductSandbox and 101 is the item number.</p>
        <label>Project prefix<input name="identifier" required pattern="[a-zA-Z][a-zA-Z0-9]{0,9}" maxLength={10}
          defaultValue={prefix} onInput={e => e.currentTarget.setCustomValidity('')}/></label>
        <small>Start with a letter and use up to 10 letters or digits. For example, CRM gives you CRM-101.</small>
        <p>Changing the prefix updates automatic IDs across all scenarios. Custom IDs stay the same. Edit an item to give it a custom ID.</p>
        {actions('Save changes')}
      </form>
    </Dialog>}
    {modal === 'item' && <Dialog title={editing ? 'Edit ' + itemKey(editing, prefix) : 'Add backlog item'} close={close}>
      <form onSubmit={submit}>
        <label>Item title<input required pattern=".*\S.*" name="name" maxLength={120} defaultValue={editing?.title}/></label>
        <div>
          <div className="grid grid-cols-2 gap-3">
            <label>Item ID<input name="identifier" pattern="[A-Za-z0-9][A-Za-z0-9_\-]{0,23}" maxLength={24}
              placeholder={automaticKey} defaultValue={editing?.customKey} onInput={e => e.currentTarget.setCustomValidity('')}/></label>
            <label>Priority<select name="priority" defaultValue={editing?.priority ?? 'Medium'}>{priorities.map(p => <option key={p}>{p}</option>)}</select></label>
          </div>
          <small className="mt-2">Leave blank for {automaticKey} or enter a unique ID like CRM-42. Use letters, digits, hyphens or underscores.</small>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label>{units[unit]}<input required type="number" name="estimate" {...inputLimits(unit)}
            defaultValue={editing ? estimate(editing, unit) : unit === 'points' ? 3 : undefined}/></label>
          <label>Business value (1–100)<input required type="number" name="value" min="1" max="100" defaultValue={editing?.value ?? 50}/></label>
        </div>
        <div>
          <GuideSection topic={estimateTopic}/>
          <GuideSection topic="value"/>
        </div>
        {editing ? <><p>Edits apply to all scenarios.</p><button className="remove" type="button" onClick={() => show('remove')}><Trash2/>Delete item</button></> :
          <label><input type="checkbox" name="include"/> Include in {scenario.name}</label>}
        {actions(editing ? 'Save changes' : 'Add item')}
      </form>
    </Dialog>}
    {modal === 'remove' && editing && <Dialog title="Delete item?" close={close}>
      <p>Remove “{editing.title}” and its requirements from the backlog and every scenario?</p>
      {actions('Delete item', () => {setData(removeItem(data, editing.id)); close()}, true)}
    </Dialog>}
    {modal === 'deleteScenario' && <Dialog title="Delete scenario?" close={close}>
      <p>Delete “{scenario.name}”? Your backlog will stay intact.</p>
      {actions('Delete scenario', () => {setData({ ...data, active: 0, scenarios: scenarios.filter((_,i) => i !== active) }); close()}, true)}
    </Dialog>}
    {modal === 'reset' && <Dialog title="Reset demo data?" close={close}>
      <p>This will replace ScopeShift backlog items, requirements and release scenarios with the original demo. Agent sessions and reports will remain. This action cannot be undone.</p>
      {actions('Reset demo data', () => {setBlocked(false); setData({...demo, items:initializeItems(demo.items)}); setFeatureId(undefined); clearFilters(); close()}, true)}
    </Dialog>}
    {modal === 'compare' && <Dialog title="Compare scenarios" close={close} wide>
      <p className="mb-3">Differences are relative to {scenario.name}. Effort differences appear only for fully estimated plans using the same unit.</p>
      <GuideSection topic="scenarios"/>
      {scenarios.length === 1 && <button className="mt-4" onClick={() => show('new')}>Create another scenario</button>}
      {scenarios.map((s,i) => {
        const m = summarize(items,s)
        const difference = effortDifference(m, stats)
        const delta = (n: number, format: (amount: number) => string) =>
          i !== active && <small>({n > 0 ? '+' : ''}{format(n)})</small>
        return <div key={i} className="comparison">
          <div className="flex justify-between gap-2 items-center"><strong>{s.name}</strong>
            {i === active ? <span className="badge">Active</span> : <button className="compact" onClick={() => {setData({...data, active:i}); clearFilters(); close()}}>Open</button>}</div>
          <Gauge percent={m.percent}/>
          <dl className="comparison-stats">
            <dt>Effort</dt>
            <dd>{m.effort} of {formatEffort(m.capacity, s.unit)}
              {difference !== undefined && delta(difference, n => formatEffort(n, s.unit))}
            </dd>
            <dt>Capacity used</dt>
            <dd>{m.missing.length ? 'Partial estimate' : formatUsage(m.percent)}</dd>
            <dt>Backlog value in scope</dt>
            <dd>{valueShare(m.value, totalValue)}</dd>
            <dt>Value score</dt>
            <dd>{valuePoints(m.value)}
              {delta(m.value - stats.value, valuePoints)}
            </dd>
          </dl>
          <strong className={m.overloaded ? 'text-red-700' : ''}>{capacityStatus(m)}</strong>
          <details><summary>View scope ({m.count} {m.count === 1 ? 'item' : 'items'})</summary>
            {items.filter(item => s.scope.includes(item.id)).map(item => {
              const amount = estimate(item, s.unit)
              return <p key={item.id}>{itemKey(item, prefix)} {item.title} ({amount === undefined ? 'Estimate needed' : formatEffort(amount, s.unit)})</p>
            })}{!m.count && 'No items selected.'}
          </details>
        </div>
      })}
    </Dialog>}
    {modal === 'help' && <Dialog title={agentPage?'Agent Scenarios quick guide':proof ? 'SpecProof quick guide' : 'ScopeShift quick guide'} close={close} wide>
      {agentPage?<div className="grid gap-3">
        <p><strong>Write your own request.</strong> In Playground, choose an agent and describe what you need in English. Use fictional data. Browser AI is optional and interprets your messages locally.</p>
        <p><strong>Try a walkthrough.</strong> Choose a guided scenario and follow the numbered buttons. Choose Continue on my own to take over, or New request to start fresh. History lets you return to a conversation.</p>
        <p><strong>Test a decision.</strong> Submit and confirm as Employee. If approval is required, switch to the assigned reviewer. Expand Simulation controls to test a failure or change the rules.</p>
        <p><strong>Instant mode</strong> skips the short pause before simulated replies. It does not change model speed or business rules.</p>
        <p>Use Scenario Builder to save a repeatable test. Evaluation Lab checks the result against your expectations. Activity log shows the checks made in your current conversation.</p>
      </div>:proof ? <SpecGuide/> : <QuickGuide first={topic} plan={{items, scenario, prefix}}/>}
    </Dialog>}
  </div>
}
