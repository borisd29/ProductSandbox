import { useEffect, useState, type FormEvent } from 'react'
import { Box, Calculator, Check, ChevronDown, ChevronRight, CircleCheck,
  CircleHelp, FileCheck2, GitCompare, Layers, ListChecks, Menu, Pencil,
  Plus, RotateCcw, Search, SlidersHorizontal, Trash2, TriangleAlert,
  Gem, ListFilter, PanelLeft, Hash } from 'lucide-react'
import { backlogValue, valueShare, itemKey, uniqueKeys, nextItemId } from './model'
import { capacityStatus, effortDifference, effortLabel, estimate, formatEffort, inputLimits,
  timeInHours, units, valuePoints, formatUsage, priorities, removeItem, summarize, withCapacity,
  type Unit, type Item, type Scenario } from './model'
import { CapacityFields } from './CapacityFields'
import { Dialog } from './Dialog'
import { SpecProof, SpecGuide } from './SpecProof'
import { needsReview, review } from './requirements'
import { GuideSection, QuickGuide, type Topic } from './Guide'

import { LayoutDashboard, Upload, History, TableProperties, ListTodo } from 'lucide-react'
import {Overview,SourceDetails} from './Overview'
import {PriorityLab} from './PriorityLab'
import {Importer,Templates,HistoryView} from './Import'
import {savedWorkspace,persist} from './database'
import {demoChanges,prepareWorkspace} from './demoData'
import {type Screen,get,relationIndex} from './schema'
import {release} from './scoring'
import type {Workspace} from './model'
import './lab.css'

function Gauge({ percent }: { percent: number }) {
  return <div className="gauge" aria-hidden="true">
    <div style={{ width: Math.min(percent, 100) + '%' }} className={percent > 100 ? 'danger' : ''}/>
  </div>
}

type Modal = 'new' | 'settings' | 'compare' | 'item' | 'remove' | 'reset' | 'clearDemo' | 'help' | 'deleteScenario' | 'keys'

const navHints:Partial<Record<Screen,string>>={PriorityLab:'Rank work items',ScopeShift:'Plan a release',SpecProof:'Check requirements','Smart Import':'Add items in bulk'}
const destinations=[
  ['Overview',LayoutDashboard],['Product Backlog',ListTodo],['PriorityLab',ListChecks],['ScopeShift',Layers],['SpecProof',FileCheck2],
  ['Smart Import',Upload],['Import History',History],['Mapping Templates',TableProperties],
] as const
export default function App(){
  const [project,set]=useState(()=>{try{return localStorage.getItem('productsandbox.project')==='demo'?'demo':'main'}catch{return 'main'}})
  const [initial,show]=useState<Workspace>()
  const [error,warn]=useState('')
  useEffect(()=>{
    savedWorkspace(project).then(w=>{
      show(prepareWorkspace(project,w))
    }).catch(()=>warn('Cannot open this project. Check browser storage and reload. Your existing records have not been overwritten.'))
  },[project])
  if(!initial)return <main><p>{error||'Opening local workspace…'}</p></main>
  return <Project project={project} initial={initial} switchProject={()=>{
    const next=project==='main'?'demo':'main'
    try{localStorage.setItem('productsandbox.project',next)}catch{/* session only */}
    show(undefined);set(next)
  }}/>
}
function Project({initial,project,switchProject}:{initial:Workspace;project:string;switchProject:()=>void}){
  const [data,store]=useState(initial)
  const [failed,setFailed]=useState(false)
  const [saving,pending]=useState(0)
  const [page,setPage]=useState<Screen>('Overview')
  const [version,bump]=useState(0)
  async function commit(w:Workspace){
    await persist(project,w)
    store(w);setFailed(false)
  }
  function setData(w:Workspace){
    store(w);pending(n=>n+1)
    void persist(project,w,true).then(()=>setFailed(false)).catch(()=>setFailed(true)).finally(()=>pending(n=>n-1))
  }
  const [modal, show] = useState<Modal>()
  const [demoError,setDemoError] = useState('')
  const [applying,setApplying] = useState(false)
  const resetting = modal === 'reset'
  const preview = resetting || modal === 'clearDemo' ? demoChanges(data,project,resetting) : undefined
  const [topic, setTopic] = useState<Topic>()
  const [editing, edit] = useState<Item>()
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('All items')
  const [sort,setSort]=useState('Default order')
  const [feedback,announce]=useState('')
  const [dirty,draftChanged]=useState(false)
  const [destination,setDestination]=useState<{screen:Screen;id?:number;switchProject?:boolean}>()
  useEffect(()=>{
    if(!dirty)return
    const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue=true}
    window.addEventListener('beforeunload',warn)
    return ()=>window.removeEventListener('beforeunload',warn)
  },[dirty])
  useEffect(()=>{
    if(!feedback)return
    const timer=setTimeout(()=>announce(''),4500)
    return ()=>clearTimeout(timer)
  },[feedback])
  const [menu, setMenu] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const { scenarios, items, active } = data
  const scenario = scenarios[active]
  const proof=page==='SpecProof'
  const [featureId, setFeatureId] = useState<number>()
  const [lastIncluded, setLastIncluded] = useState<number>()
  const feature = items.find(i => i.id === featureId) ?? items[0]
  const gaps = needsReview(items, scenario.scope)
  function go(screen:Screen,id?:number){
    if(dirty){setMenu(false);setDestination({screen,id});return}
    visit(screen,id)
  }
  function visit(screen:Screen,id?:number){
    announce('');setFeatureId(id);setPage(screen);setMenu(false);bump(x=>x+1);clearFilters();window.scrollTo(0,0)
  }
  const props={data,commit,change:setData,go,edit:openItem,draftChanged}
  function navigate(toProof:boolean,id?:number){go(toProof?'SpecProof':'ScopeShift',id)}
  const stats = summarize(items, scenario)
  const overlaps=page==='ScopeShift'?[...relationIndex(items).parents].filter(([id,kids])=>scenario.scope.includes(id)&&kids.some(c=>scenario.scope.includes(c.id))).map(([id])=>id):[]
  const issues=page==='ScopeShift'?release(items,scenario,[],false,false).warnings:[]
  const totalValue = backlogValue(items)
  const prefix = data.prefix ?? 'PS'
  const draftId = editing?.id ?? nextItemId(data)
  const automaticKey = itemKey({id: draftId}, prefix)
  const { unit, missing } = stats
  const unitName = units[unit].toLowerCase()
  const estimateTopic = unit === 'points' ? 'points' : 'time'
  const saved = !failed

  function update(patch: Partial<Scenario>) {
    setData({ ...data, scenarios: scenarios.map((s, i) => i === active ? { ...s, ...patch } : s) })
  }
  function toggle(id: number) {
    const ids = new Set(scenario.scope)
    setLastIncluded(ids.has(id) ? undefined : id)
    if (ids.has(id)) ids.delete(id)
    else ids.add(id)
    const impact=summarize(items,{...scenario,scope:[...ids]})
    announce(itemKey(items.find(i=>i.id===id)!,prefix)+(ids.has(id)?' added. ':' removed from release. ')+capacityStatus(impact)+'.')
    update({ scope: [...ids] })
  }
  function clearFilters() { setSearch(''); setFilter('All items');setSort('Default order') }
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
      const amount = form.get('estimate')?Number(form.get('estimate')):undefined
      const item: Item = { ...editing, info:{...editing?.info,description:String(form.get("description")),notes:String(form.get("notes"))}, id: draftId, customKey, title: name,
        ...(unit === 'points' ? { points: amount } : { hours: amount===undefined?undefined:timeInHours(amount, unit) }),
        value: form.get('value')?Number(form.get('value')):undefined,
        priority: form.get('priority') as Item['priority'] }
      if (editing) setData({ ...data, items: items.map(i => i.id === item.id ? item : i) })
      else {
        const scope = form.has('include') ? [...scenario.scope, item.id] : scenario.scope
        setData({ ...data, items: [item, ...items], nextId: draftId + 1,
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
        setData({ ...data, active: scenarios.length, scenarios: [...scenarios, { ...plan, name, scope, sample:undefined }] })
        clearFilters()
      } else update({ ...plan, name, sample:undefined })
    }
    announce(modal==='item'?(editing?'Updated ':'Added ')+name+'.':modal==='new'?'Created '+name+'.':'Changes applied.')
    close()
  }
  const visible = items.filter(i => {
    const included = scenario.scope.includes(i.id)
    return (itemKey(i, prefix) + ' ' + i.title+' '+get(i,'key')).toLowerCase().includes(search.trim().toLowerCase()) &&
      (filter === 'All items' || filter === i.priority || (filter === 'In scope' && included) ||
        (filter === 'Out of scope' && !included) || (filter==='Missing estimate'&&estimate(i,unit)===undefined) ||
        (filter==='Missing value'&&i.value===undefined)||(filter==='Needs review'&&!review(i.spec).complete))
  }).sort((a,b)=>sort==='Highest value'?(b.value??-1)-(a.value??-1):
    sort==='Lowest effort'?(estimate(a,unit)??Infinity)-(estimate(b,unit)??Infinity):
    sort==='Priority'?priorities.indexOf(a.priority)-priorities.indexOf(b.priority):
    sort==='Title'?a.title.localeCompare(b.title):0)
  const actions = (label: string, run?: () => void, danger = false) =>
    <footer><button type="button" onClick={close}>Cancel</button>
      <button className={danger ? 'danger' : 'primary'} type={run ? 'button' : 'submit'} onClick={run}>{label}</button></footer>

  return <div className={collapsed ? 'shell collapsed' : 'shell'}>
    {menu && <button className="scrim" aria-label="Close menu" onClick={() => setMenu(false)} />}
    <aside className={menu ? 'open' : ''}>
      <div className="brand"><span><Box size={23} strokeWidth={2.2}/></span>ProductSandbox</div>
      <nav>
        <div className="eyebrow">Workspace</div>
        {destinations.map(([screen,Icon])=><div key={screen}>
          {screen==='Smart Import'&&<div className="eyebrow mt-6">Data management</div>}
          <button className={'navlink '+(page===screen?'current':'')} aria-label={screen} aria-current={page===screen?'page':undefined} onClick={()=>page===screen?setMenu(false):go(screen)}><Icon/><span>{screen}{navHints[screen]&&<small>{navHints[screen]}</small>}</span></button>
        </div>)}
      </nav>
      <div className="mt-auto p-4">
        <button className="navlink" onClick={() => guide()}><CircleHelp/>Quick guide</button>
        <button className="navlink" onClick={() => {setMenu(false); setDemoError(''); show('clearDemo')}}><Trash2/>Delete demo data</button>
        <button className="navlink" onClick={() => {setMenu(false); setDemoError(''); show('reset')}}><RotateCcw/>Reset demo data</button>
      </div>
      <div className="profile flex items-center gap-3"><span>PO</span><div><strong>Product Owner</strong><small>{project==='demo'?'Demo project':'Local workspace'}</small></div></div>
    </aside>
    <div className="workspace">
      <header>
        <button className="icon desktop" aria-label="Toggle sidebar" onClick={() => setCollapsed(!collapsed)}><PanelLeft/></button>
        <button className="icon mobile" aria-label="Open menu" onClick={() => setMenu(true)}><Menu/></button>
        <span className="breadcrumb">Workspace <ChevronRight size={14}/></span><strong>{page}</strong>
        <button className="guide-link" aria-label="Help for this page" onClick={()=>guide()}><CircleHelp/></button>
        <div className="ml-auto flex items-center gap-2 text-xs">
          {saving?'Saving…':saved ? <><CircleCheck size={16} color="#078360"/>Saved locally</> : <><TriangleAlert/>Unsaved changes</>}
        </div>
      </header>
      <main>
        {feedback&&saved&&<button className="save-feedback" onClick={()=>announce('')}><CircleCheck/><span role="status">{feedback}</span> ×</button>}
        {!saved && <p className="warning mb-4">Changes could not be saved. Back up your project from Overview and check browser storage.</p>}
        {project==='demo'&&<div className="unit-note mb-4">Synthetic demo project <button className="guide-link ml-3" onClick={()=>dirty?setDestination({screen:'Overview',switchProject:true}):switchProject()}>Return to my workspace</button></div>}
        {page==='Overview'?<Overview {...props} project={project} switchProject={switchProject}/>:
          page==='PriorityLab'?<PriorityLab {...props} key={version} incomplete={featureId===-1}/>:
          page==='Smart Import'?<Importer {...props} key={version} start={featureId}/>:
          page==='Import History'?<HistoryView {...props}/>:page==='Mapping Templates'?<Templates {...props}/>:
          proof ? <SpecProof items={items} prefix={prefix} item={feature} select={setFeatureId} back={() => navigate(false)} add={()=>openItem()}
          save={spec => setData({...data, items: items.map(i => i.id === feature.id ? {...i, spec} : i)})}/> : <>
        {page==='ScopeShift'?<>
        <div className="heading flex justify-between items-center flex-wrap gap-4">
          <div><h1>ScopeShift</h1><p>Select work below to see how much capacity it uses. Create a scenario to try a different plan.</p></div>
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
              <div><b>{valueShare(stats.value, totalValue)}</b> {totalValue ? 'of scored value' : 'No scored items'}</div>
              <button className="guide-link" onClick={() => guide('coverage')}>See value breakdown</button>
            </div>
          </div>
          {stats.overloaded && <p className="warning mt-5" role="alert">Release overloaded. Remove at least {formatEffort(-stats.remaining, unit)} or increase team capacity in Scenario settings.</p>}
          {missing.length > 0 && <div className="missing-notice" role="status">
            <p>{missing.length} selected {missing.length === 1 ? 'item needs' : 'items need'} an estimate in {unitName}. The chart shows only estimated work.</p>
            <button className="compact" onClick={() => openItem(missing[0])}>Estimate {itemKey(missing[0], prefix)}</button>
          </div>}
          {!!issues.length&&<details className="release-check">
            <summary>{issues.length} hierarchy or dependency warnings. All selected estimates count.</summary>
            {issues.map(w=><p key={w}>{w}</p>)}
            {!!overlaps.length&&<button onClick={()=>{if(confirm('Remove '+overlaps.length+' parent items from this release only?'))update({scope:scenario.scope.filter(id=>!overlaps.includes(id))})}}>Keep child items only</button>}
          </details>}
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

        </>:<div className="heading"><h1>Product Backlog</h1><p>Select a title to edit it. Changes to item details apply across all releases.</p></div>}
        <section className="backlog">
          <div className="toolbar flex items-center gap-2.5 flex-wrap">
            <h2>{page==='ScopeShift'?'Choose release items':'Work items'}</h2><span className="count" aria-live="polite">{visible.length===items.length?items.length:visible.length+' of '+items.length}</span>
            <button className="guide-link" onClick={() => show('keys')}><Hash/>Item IDs</button>
            <label className="search"><Search/><input autoComplete="off" type="search" aria-label="Search backlog" placeholder="Search items..." value={search} onChange={e => setSearch(e.target.value)}/></label>
            <div className="selector compact control"><ListFilter/>{filter === 'All items' ? 'Filter' : filter}
              <select aria-label="Filter backlog" value={filter} onChange={e => setFilter(e.target.value)}>
                {['All items','In scope','Out of scope','Missing estimate','Missing value','Needs review',...priorities].map(v => <option key={v}>{v}</option>)}
              </select>
            </div>
            <button className="compact" onClick={()=>go("Smart Import")}><Upload/>Import Backlog</button><button className="compact primary" onClick={() => openItem()}><Plus/>Add item</button>
          </div>
          <div className="backlog-options">
            <small>Check an item to include it in <strong>{scenario.name}</strong>. Select its readiness score to review requirements.</small>
            <label>Sort by <select value={sort} onChange={e=>setSort(e.target.value)}>{['Default order','Priority','Highest value','Lowest effort','Title'].map(v=><option key={v}>{v}</option>)}</select></label>
            {(search||filter!=='All items'||sort!=='Default order')&&<button className="guide-link" onClick={clearFilters}>Reset view</button>}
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
                  <td>{i.value===undefined?<button className="guide-link" onClick={open} aria-label={'Score value for '+i.title}>Add value</button>:<div className="value">{i.value}<span><i style={{width: i.value + '%'}}/></span></div>}</td>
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
      <form autoComplete="off" onSubmit={submit}>
        <label>Scenario name<input autoComplete="off" required pattern=".*\S.*" name="name" maxLength={50} defaultValue={modal === 'new' ? '' : scenario.name} onInput={e => e.currentTarget.setCustomValidity('')}/></label>
        <CapacityFields scenario={scenario}/>
        {modal === 'new' ? <label><input type="checkbox" name="copy" defaultChecked/> Copy scope from {scenario.name}</label> :
          scenarios.length > 1 && <button type="button" className="remove" onClick={() => show('deleteScenario')}><Trash2/>Delete scenario</button>}
        {actions(modal === 'new' ? 'Create scenario' : 'Save changes')}
      </form>
    </Dialog>}
    {modal === 'keys' && <Dialog title="Backlog item IDs" close={close}>
      <form autoComplete="off" onSubmit={submit}>
        <p>Each item has a unique ID for search and discussion. In PS-101, PS stands for ProductSandbox and 101 is the item number.</p>
        <label>Project prefix<input autoComplete="off" name="identifier" required pattern="[a-zA-Z][a-zA-Z0-9]{0,9}" maxLength={10}
          defaultValue={prefix} onInput={e => e.currentTarget.setCustomValidity('')}/></label>
        <small>Start with a letter and use up to 10 letters or digits. For example, CRM gives you CRM-101.</small>
        <p>Changing the prefix updates automatic IDs across all scenarios. Custom IDs stay the same. Edit an item to give it a custom ID.</p>
        {actions('Save changes')}
      </form>
    </Dialog>}
    {modal === 'item' && <Dialog title={editing ? 'Edit ' + itemKey(editing, prefix) : 'Add backlog item'} close={close}>
      <form autoComplete="off" onSubmit={submit}>
        <small>Only the title is required. You can add estimates and value later.</small>
        <label>Item title<input autoComplete="off" required pattern=".*\S.*" name="name" maxLength={500} defaultValue={editing?.title}/></label>
        <label>Description<textarea autoComplete="off" name="description" rows={2} defaultValue={editing?.info?.description}/></label>
        <label>Notes<textarea autoComplete="off" name="notes" rows={2} defaultValue={editing?.info?.notes}/></label>
        {editing&&<SourceDetails item={editing} items={items}/>}
        <div>
          <div className="grid grid-cols-2 gap-3">
            <label>Item ID<input autoComplete="off" name="identifier" pattern="[A-Za-z0-9][A-Za-z0-9_\-]{0,23}" maxLength={24}
              placeholder={automaticKey} defaultValue={editing?.customKey} onInput={e => e.currentTarget.setCustomValidity('')}/></label>
            <label>Priority<select name="priority" defaultValue={editing?.priority ?? 'Unassigned'}>{priorities.map(p => <option key={p}>{p}</option>)}</select></label>
          </div>
          <small className="mt-2">Leave blank for {automaticKey} or enter a unique ID like CRM-42. Use letters, digits, hyphens or underscores.</small>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label>{units[unit]}<input autoComplete="off" type="number" name="estimate" {...inputLimits(unit)} min="0" step={unit==="points"?0.01:inputLimits(unit).step}
            defaultValue={editing ? estimate(editing, unit) : undefined}/></label>
          <label>Business value (1–100)<input autoComplete="off" type="number" name="value" min="1" max="100" defaultValue={editing?.value}/></label>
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
    {preview && <Dialog title={resetting ? 'Reset demo data?' : 'Delete demo data?'} close={close}>
      <div className="grid gap-3">
        <p>{resetting ? 'Restore the original sample items, requirements and release scenarios in this project.' :
          preview.removed.length || preview.removedPlans.length ? 'Remove the samples from this project. You can restore the originals with Reset demo data.' :
          'There is no demo data to delete in this project. Use Reset demo data to restore the samples.'}</p>
        {!!(preview.removed.length || preview.removedPlans.length) && <details>
          <summary>Review affected items ({preview.removed.length}) and scenarios ({preview.removedPlans.length})</summary>
          {preview.removed.map(i=><p key={i.id}>{itemKey(i,prefix)} — {i.title}</p>)}
          {preview.removedPlans.map(name=><p key={name}>{name}</p>)}
        </details>}
        {!!preview.removed.length && <strong>Edits to these samples will be lost. They will be removed from all release selections.</strong>}
        <p>Your own items, imports, release plans and settings will stay.</p>
        {demoError && <p className="warning" role="alert">{demoError}</p>}
      </div>
      <footer><button onClick={close}>Cancel</button>
        {(resetting || !!preview.removed.length || !!preview.removedPlans.length) && <button className={resetting?'primary':'danger'} disabled={applying} onClick={async()=>{
          setApplying(true)
          try {
            await commit(preview.workspace)
            setLastIncluded(undefined)
            visit('Overview')
            close()
          } catch { setDemoError('Could not save this change. Check browser storage and try again.') }
          finally { setApplying(false) }
        }}>{resetting?'Reset demo data':'Delete demo data'}</button>}
      </footer>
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
    {destination&&<Dialog title="Leave this page?" close={()=>setDestination(undefined)}>
      <p>{page==='PriorityLab'?'Your temporary What-if edits':'Your unfinished import'} will be discarded. Saved items will stay in your backlog.</p>
      <footer><button onClick={()=>setDestination(undefined)}>Keep working</button>
        <button className="danger" onClick={()=>{if(destination.switchProject)switchProject();else visit(destination.screen,destination.id);setDestination(undefined)}}>Discard and leave</button></footer>
    </Dialog>}
    {modal === 'help' && <Dialog title={page+' quick guide'} close={close} wide>
      {proof ? <SpecGuide/> : page==='ScopeShift'||page==='Product Backlog'?<QuickGuide first={topic} plan={{items, scenario, prefix}}/>:
        <div className="grid gap-3">
          {page==='PriorityLab'?<>
            <p>Start with Value vs Effort if you already have story points and business value. Use RICE when you also know reach, impact, confidence and effort.</p>
            <p>Use the Incomplete filter to find missing inputs. Select rows to edit several items or preview a release with Send to ScopeShift.</p>
            <p>What-if mode keeps edits temporary. Select the changes you want to keep before applying.</p>
          </>:page==='Overview'?<>
            <p>Start with Add item or import several tasks. Each task appears across the same workspace.</p>
            <p>Use PriorityLab to decide what matters, SpecProof to check what is missing and ScopeShift to see what fits.</p>
            <p>Use Back up project to save a copy outside your browser.</p>
          </>:<>
            <p>Choose manual entry, paste a list or select a file. Each row becomes a work item. Only a title is required.</p>
            <p>Mapping connects each source column to a field. Review uncertain matches and confirm the preview before saving.</p>
            <p>For repeated imports, reuse the source identifier and save a mapping template. Import History lets you undo a batch while protecting later edits.</p>
          </>}
        </div>}
    </Dialog>}
  </div>
}
