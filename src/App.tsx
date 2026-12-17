import {PageHeading, ImportButton} from './PageHeading'
import { useEffect, useState, useMemo, useRef, lazy, Suspense, type FormEvent } from 'react'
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
import { WorkflowGuide, GuideSection, QuickGuide, type Topic } from './Guide'

import { LayoutDashboard, Upload, History, TableProperties, ListTodo } from 'lucide-react'
import {Overview,SourceDetails} from './Overview'
import {download} from './files'
import {savedWorkspace,persist,fromBackup} from './database'
import {demoChanges,prepareWorkspace} from './demoData'
import {type Screen,get,scopeChecks} from './schema'
import type {Workspace} from './model'
import './lab.css'
import './experience.css'

const PriorityLab=lazy(async()=>({default:(await import('./PriorityLab')).PriorityLab}))
const Importer=lazy(async()=>({default:(await import('./Import')).Importer}))
const Templates=lazy(async()=>({default:(await import('./Import')).Templates}))
const HistoryView=lazy(async()=>({default:(await import('./Import')).HistoryView}))

function sourceLabel(item:Item){
  if(!item.origin)return item.sampleId?'Synthetic':'Manual'
  const source=item.origin.system==='Manual'?'Manual entry':'Imported'
  const edited=Object.entries(item.origin.baseline).some(([k,v])=>get(item,k)!==v)
  return edited?source+', edited':source
}

function Gauge({ percent }: { percent: number }) {
  return <div className="gauge" aria-hidden="true">
    <div style={{ width: Math.min(percent, 100) + '%' }} className={percent > 100 ? 'danger' : ''}/>
  </div>
}

type Modal = 'project' | 'bulk' | 'guide' | 'new' | 'settings' | 'compare' | 'item' | 'remove' | 'reset' | 'clearDemo' | 'help' | 'deleteScenario' | 'keys'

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
  if(!initial)return <main className="lab"><section>
    {error?<><h1>Project unavailable</h1><p role="alert">{error}</p>
      <p>Keep this site's data. Close other tabs, allow browser storage and check free space. You can also restore a trusted project backup here.</p>
      <div className="lab-row"><button onClick={()=>location.reload()}>Retry</button>
        <label className="file-pick">Restore backup<input type="file" accept=".json" onChange={async e=>{
          const file=e.target.files?.[0];e.target.value=''
          if(!file)return
          try{
            if(file.size>50000000)throw Error('Backup exceeds 50 MB.')
            const restored=prepareWorkspace(project,fromBackup(await file.text()))
            if(!confirm('Replace the unreadable '+(project==='demo'?'demo project':'workspace')+' with a backup containing '+restored.items.length+' items?'))return
            await persist(project,restored);show(restored)
          }catch(e){warn('Unable to restore the project. '+String(e))}
        }}/></label>
      </div></>:<p role="status">Opening local workspace…</p>}
  </section></main>
  return <Project project={project} initial={initial} switchProject={()=>{
    const next=project==='main'?'demo':'main'
    try{localStorage.setItem('productsandbox.project',next)}catch{/* session only */}
    show(undefined);set(next)
  }}/>
}
function Project({initial,project,switchProject}:{initial:Workspace;project:string;switchProject:()=>void}){
  const [data,store]=useState(initial)
  const [failed,setFailed]=useState(false)
  function switchSafely(){
    if(failed||saving){announce('Wait for Saved locally before switching projects.');return}
    switchProject()
  }
  const [saving,pending]=useState(0)
  const [page,setPage]=useState<Screen>('Overview')
  useEffect(()=>{document.title=page+' | ProductSandbox'},[page])
  const [version,bump]=useState(0)
  const [committing,setCommitting]=useState(false)
  async function commit(w:Workspace){
    if(committing)throw Error('Wait for the current save to finish.')
    setCommitting(true)
    try{
      await persist(project,w)
      store(w);setFailed(false)
    }finally{setCommitting(false)}
  }
  function setData(w:Workspace){
    store(w);pending(n=>n+1)
    void persist(project,w,true).then(()=>setFailed(false)).catch(()=>setFailed(true)).finally(()=>pending(n=>n-1))
  }
  const [modal, show] = useState<Modal>()
  const [demoError,setDemoError] = useState('')
  const [applying,setApplying] = useState(false)
  const projectName = project === 'demo' ? 'Demo workspace' : 'My workspace'
  const samples = modal === 'project' ? demoChanges(data,project,false) : undefined
  const canDelete = samples && (samples.removed.length > 0 || samples.removedPlans.length > 0)
  const resetting = modal === 'reset'
  const preview = resetting || modal === 'clearDemo' ? demoChanges(data,project,resetting) : undefined
  const [topic, setTopic] = useState<Topic>()
  const [editing, edit] = useState<Item>()
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('All items')
  const [sort,setSort]=useState('Default order')
  const [offset,move]=useState(0)
  const [bulkMode,setBulkMode]=useState(false)
  const [picked,pick]=useState(new Set<number>())
  const [feedback,announce]=useState('')
  const [dirty,draftChanged]=useState(false)
  const workspaceBusy = failed || saving > 0 || committing
  const [destination,setDestination]=useState<{screen:Screen;id?:number;switchProject?:boolean}>()
  useEffect(()=>{
    if(!dirty&&!failed)return
    const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue=true}
    window.addEventListener('beforeunload',warn)
    return ()=>window.removeEventListener('beforeunload',warn)
  },[dirty,failed])
  useEffect(()=>{
    if(!feedback)return
    const timer=setTimeout(()=>announce(''),4500)
    return ()=>clearTimeout(timer)
  },[feedback])
  const [menu, setMenu] = useState(false)
  const [collapsed, setCollapsed] = useState(()=>{try{return localStorage.getItem('productsandbox.compact')==='true'}catch{return false}})
  const opener=useRef<HTMLButtonElement>(null)
  const sidebar=useRef<HTMLElement>(null)
  useEffect(()=>{
    if(!menu)return
    sidebar.current?.querySelector<HTMLButtonElement>('.current')?.focus()
    const dismiss=(e:KeyboardEvent)=>{if(e.key==='Escape')setMenu(false)}
    const desktop=window.matchMedia('(min-width:1051px)')
    const resize=()=>setMenu(false)
    desktop.addEventListener('change',resize)
    window.addEventListener('keydown',dismiss)
    return ()=>{desktop.removeEventListener('change',resize);window.removeEventListener('keydown',dismiss);opener.current?.focus()}
  },[menu])
  const { scenarios, items, active } = data
  const scenario = scenarios[active]
  const proof=page==='SpecProof'
  const [featureId, setFeatureId] = useState<number>()
  const [lastIncluded, setLastIncluded] = useState<number>()
  const feature = items.find(i => i.id === featureId) ?? items[0]
  const gaps = useMemo(()=>page==='ScopeShift'?needsReview(items,scenario.scope):[],[page,items,scenario])
  function go(screen:Screen,id?:number){
    if(dirty){setMenu(false);setDestination({screen,id});return}
    visit(screen,id)
  }
  function visit(screen:Screen,id?:number){
    announce('');setFeatureId(id);setPage(screen);setMenu(false);bump(x=>x+1);clearFilters();setBulkMode(false);pick(new Set());
    if(screen==='Product Backlog'&&id){const target=items.find(i=>i.id===id);if(target)setSearch(itemKey(target,data.prefix))}
    window.scrollTo(0,0)
  }
  const props={data,commit,change:setData,go,edit:openItem,draftChanged}
  function navigate(toProof:boolean,id?:number){go(toProof?'SpecProof':'ScopeShift',id)}
  const scoped=useMemo(()=>new Set(scenario.scope),[scenario])
  const planning=page==='ScopeShift'||page==='Product Backlog'
  const checks=useMemo(()=>scopeChecks(planning?items:[],scenario.scope),[planning,items,scenario])
  const stats = useMemo(()=>summarize(planning?items:[], scenario, checks),[planning,items,scenario,checks])
  const overlaps=checks.excluded
  const issues=checks.conflicts
  const totalValue = useMemo(()=>backlogValue(items),[items])
  const prefix = data.prefix ?? 'PS'
  const draftId = editing?.id ?? (modal==='item' ? nextItemId(data) : data.nextId)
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
  function clearFilters() { move(0); setSearch(''); setFilter('All items');setSort('Default order') }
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
  const visible = (planning?items:[]).filter(i => {
    const included = scoped.has(i.id)
    return (itemKey(i, prefix) + ' ' + i.title+' '+get(i,'key')+' '+get(i,'external')+' '+get(i,'issueId')).toLowerCase().includes(search.trim().toLowerCase()) &&
      (filter === 'All items' || filter === i.priority || (filter === 'In scope' && included) ||
        (filter === 'Out of scope' && !included) || (filter==='Missing estimate'&&estimate(i,unit)===undefined) ||
        (filter==='Imported'&&!!i.origin&&i.origin.system!=='Manual')||(filter==='Manual'&&(!i.origin||i.origin.system==='Manual')&&!i.sampleId)||(filter==='Synthetic'&&!!i.sampleId)||
        (filter==='Missing value'&&i.value===undefined)||(filter==='Needs review'&&!review(i.spec).complete))
  }).sort((a,b)=>sort==='Highest value'?(b.value??-1)-(a.value??-1):
    sort==='Lowest effort'?(estimate(a,unit)??Infinity)-(estimate(b,unit)??Infinity):
    sort==='Priority'?priorities.indexOf(a.priority)-priorities.indexOf(b.priority):
    sort==='Title'?a.title.localeCompare(b.title):0)
  const first=Math.min(offset,Math.max(0,Math.floor((visible.length-1)/50)*50))
  const rows=visible.slice(first,first+50)
  const chosen=bulkMode?items.filter(i=>picked.has(i.id)):[]
  const tableRegion=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    if(tableRegion.current)tableRegion.current.scrollTop=0
  },[first,search,filter,sort,page])
  const addActions = <>
    <ImportButton go={go}/>
    <button className="primary" onClick={()=>openItem()}><Plus/>Add item</button>
  </>
  const actions = (label: string, run?: () => void, danger = false) =>
    <footer><button type="button" onClick={close}>Cancel</button>
      <button className={danger ? 'danger' : 'primary'} type={run ? 'button' : 'submit'} onClick={run}>{label}</button></footer>

  return <div inert={committing} className={collapsed ? 'shell collapsed' : 'shell'}>
    {menu && <button className="scrim" aria-label="Close menu" onClick={() => setMenu(false)} />}
    <aside ref={sidebar} className={menu ? 'open' : ''}>
      <div className="brand"><span><Box size={23} strokeWidth={2.2}/></span><b>ProductSandbox</b></div>
      <nav aria-label="Main">
        <div className="eyebrow">Workspace</div>
        {destinations.map(([screen,Icon])=><div key={screen}>
          {screen==='Smart Import'&&<div className="eyebrow mt-6">Data management</div>}
          <button className={'navlink '+(page===screen?'current':'')} title={screen} aria-label={screen} aria-current={page===screen?'page':undefined} onClick={()=>page===screen?setMenu(false):go(screen)}><Icon/><span>{screen}{navHints[screen]&&<small>{navHints[screen]}</small>}</span></button>
        </div>)}
      </nav>
      <div className="side-actions mt-auto">
        <div className="eyebrow">Help</div>
        <button className="navlink" title="Quick Guide" aria-label="Quick Guide" onClick={() => {setMenu(false);show('guide')}}><CircleHelp/><span>Quick Guide</span></button>
      </div>
    </aside>
    <div className="workspace" inert={menu}>
      <header><div className="topbar">
        <button className="icon desktop" aria-label="Toggle sidebar" aria-expanded={!collapsed} onClick={() => {setCollapsed(!collapsed);try{localStorage.setItem("productsandbox.compact",String(!collapsed))}catch{/* session only */}}}><PanelLeft/></button>
        <button className="icon mobile" ref={opener} aria-label="Open menu" onClick={() => setMenu(true)}><Menu/></button>
        <span className="breadcrumb">{destinations.slice(5).some(([name])=>name===page)?'Data management':'Workspace'} <ChevronRight size={14}/></span><strong>{page}</strong>
        <button className="guide-link" title="Help for this page" aria-label="Help for this page" onClick={()=>guide()}><CircleHelp/></button>
        <button className="ml-auto project-label" aria-haspopup="dialog" aria-expanded={modal==='project'}
          title="Switch workspace or manage demo data" onClick={()=>{setDemoError('');show('project')}}>
          {projectName}<ChevronDown/>
        </button>
        <div role="status" className="save-state flex items-center gap-2 text-xs">
          {saving?'Saving…':saved ? <><CircleCheck size={16} color="#078360"/>Saved locally</> : <><TriangleAlert/>Unsaved changes</>}
        </div>
      </div></header>
      <main>
        {feedback&&saved&&<button className="save-feedback" onClick={()=>announce('')}><CircleCheck/><span role="status">{feedback}</span> ×</button>}
        {!saved && <div role="alert" className="warning mb-4 lab-row">Changes could not be saved. Check free space before closing this tab.
          <button onClick={()=>setData(data)}>Retry save</button>
          <button onClick={()=>download('productsandbox-recovery.json',{version:1,workspace:data})}>Back up unsaved work</button>
        </div>}
        <Suspense fallback={<p role="status">Opening {page}…</p>}>
        {page==='Overview'?<Overview {...props} project={project} projectName={projectName}/>:
          page==='PriorityLab'?<PriorityLab {...props} key={version} incomplete={featureId===-1} focusId={featureId}/>:
          page==='Smart Import'?<Importer {...props} key={version} start={featureId}/>:
          page==='Import History'?<HistoryView {...props}/>:page==='Mapping Templates'?<Templates {...props}/>:
          proof ? <SpecProof items={items} prefix={prefix} item={feature} select={setFeatureId} back={() => navigate(false)} backlog={()=>go("Product Backlog",feature?.id)} add={()=>openItem()}
          save={spec => setData({...data, items: items.map(i => i.id === feature.id ? {...i, spec} : i)})}/> : <>
        {page==='ScopeShift'?<>
        <PageHeading title="ScopeShift" description="Selections update the active plan. Create a scenario to explore alternatives.">
          <button onClick={() => show('compare')}><GitCompare/>Compare scenarios</button>
          <button className="primary" onClick={() => show('new')}><Plus/>New scenario</button>
        </PageHeading>
        <section className="summary">
          <div className="scenario-header">
            <div className="flex items-center gap-3 min-w-0">
              <span className="tile blue"><Layers/></span>
              <div className="min-w-0"><small>Active scenario</small>
                <div className="selector"><strong>{scenario.name}</strong><ChevronDown size={16}/>
                  <select aria-label="Active scenario" value={active} onChange={e => {setLastIncluded(undefined);setData({ ...data, active: +e.target.value })}}>
                    {scenarios.map((s,i) => <option key={i} value={i}>{s.name}</option>)}
                  </select>
                </div>
              </div>
            </div>
            <div className="scenario-actions">
              <button className="guide-link" onClick={() => guide('scenarios')}><CircleHelp/>Scenario guide</button>
              <button className="compact" onClick={() => show('settings')}><SlidersHorizontal/>Scenario settings</button>
            </div>
          </div>
          <div className="metrics" aria-live="polite">
            <div>
              <div className="capacity-label">
                <strong>Team capacity</strong>
                <span className={stats.overloaded ? 'badge over' : missing.length ? 'badge pending' : 'badge'}>
                  {stats.overloaded || missing.length ? <TriangleAlert size={14}/> : <Check size={14}/>}{capacityStatus(stats)}
                </span>
              </div>
              <div className="metric-number"><b>{stats.effort}</b><span>/ {formatEffort(stats.capacity, unit)}</span>
                <strong className="ml-auto">{missing.length ? 'Partial estimate' : formatUsage(stats.percent) + ' used'}</strong></div>
              <Gauge percent={stats.percent}/>
            </div>
            <div><span className="metricLabel"><ListChecks/>In scope</span><div className="metric-number"><b>{stats.count}</b> / {items.length} items</div>
              {!!stats.count&&<button className="guide-link" onClick={()=>{
                clearFilters();setFilter('In scope')
                const target=document.getElementById('work-items')
                target?.focus({preventScroll:true})
                target?.scrollIntoView({block:'start'})
              }}>View selected items</button>}</div>
            <div><span className="metricLabel"><Gem/>{items.some(i=>i.value===undefined)?'Known value':'Business value'}</span>
              <div className="metric-number"><b>{valueShare(stats.value, totalValue)}</b> <span>{totalValue ? 'of total' : 'No scores'}</span></div>
              <button className="guide-link" onClick={() => guide('coverage')}>{totalValue?valuePoints(stats.value)+' in scope':'How to score value'}</button>
            </div>
          </div>
          {stats.overloaded && <p className="warning mt-5" role="alert">Release overloaded. Remove at least {formatEffort(-stats.remaining, unit)} or increase team capacity in Scenario settings.</p>}
          {missing.length > 0 && <div className="missing-notice" role="status">
            <p>{missing.length} selected {missing.length === 1 ? 'item needs' : 'items need'} an estimate in {unitName}. The chart shows only estimated work.</p>
            <button className="compact" onClick={() => openItem(missing[0])}>Estimate {itemKey(missing[0], prefix)}</button>
          </div>}
          {!!issues.length&&<details className="release-check" open>
            <summary>Review dependencies ({issues.length})</summary>
            {issues.map((w,index)=><p key={index}>{w}</p>)}
          </details>}
          {!!overlaps.size&&<details className="release-check">
            <summary>Parent estimates excluded ({overlaps.size}). Only selected child work counts toward capacity.</summary>
            <p>Check whether any remaining work on these parents needs its own estimate.</p>
            {items.filter(i=>overlaps.has(i.id)).map(i=><p key={i.id}>{itemKey(i,prefix)} — {i.title}</p>)}
            <button onClick={()=>{if(confirm('Remove '+overlaps.size+' parent items from this release only?'))update({scope:scenario.scope.filter(id=>!overlaps.has(id))})}}>Keep child items only</button>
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

        </>:<PageHeading title="Product Backlog" description="Select a title to edit it. Changes to item details apply across all releases.">{addActions}</PageHeading>}
        <section className="backlog">
          <div className="toolbar">
            <div className="list-heading">
              <h2 id="work-items" tabIndex={-1}>{page==='ScopeShift'?'Choose release items':'Work items'}</h2>
              <span className="count" aria-live="polite">{visible.length===items.length?items.length:visible.length+' of '+items.length}</span>
              <button className="guide-link" onClick={() => show('keys')}><Hash/>Item IDs</button>
            </div>
            {page==='ScopeShift'&&<div className="list-actions">{addActions}</div>}
            <div className="list-filters">
              <label className="search"><Search/><input autoComplete="off" type="search" aria-label="Search backlog" placeholder="Title, ID or Jira key" value={search} onChange={e => {setSearch(e.target.value);move(0)}}/></label>
              <div className="selector compact control"><ListFilter/>{filter === 'All items' ? 'Filter' : filter}
                <select aria-label="Filter backlog" value={filter} onChange={e => {setFilter(e.target.value);move(0)}}>
                  {['All items','In scope','Out of scope','Missing estimate','Missing value','Needs review','Imported','Manual','Synthetic',...priorities].map(v => <option key={v}>{v}</option>)}
              </select>
            </div>
              <label><span>Sort by</span> <select value={sort} onChange={e=>{setSort(e.target.value);move(0)}}>{['Default order','Priority','Highest value','Lowest effort','Title'].map(v=><option key={v}>{v}</option>)}</select></label>
            </div>
          </div>
          <div className="backlog-options">
            {page==='Product Backlog'&&<button className="compact" aria-pressed={bulkMode} onClick={()=>{pick(new Set());setBulkMode(!bulkMode)}}>{bulkMode?'Exit selection':'Select multiple'}</button>}
            {bulkMode?<><strong>{chosen.length} selected across all pages</strong><button className="compact" onClick={()=>pick(new Set(visible.map(i=>i.id)))}>Select all results</button><button className="compact" disabled={!chosen.length} onClick={()=>show('bulk')}>Change priority</button></>:<small>Check an item to include it in <strong>{scenario.name}</strong>. Select its readiness score to review requirements.</small>}
            {(search||filter!=='All items'||sort!=='Default order')&&<button className="guide-link" onClick={clearFilters}>Reset view</button>}
          </div>
          <div ref={tableRegion} className="overflow-x-auto backlog-grid" tabIndex={0} role="region" aria-label="Backlog items">
            <table><thead><tr><th>{bulkMode?'Pick':'Scope'}</th><th>Backlog item</th><th>Priority</th><th>{units[unit]}</th><th>Business value</th><th>Readiness</th><th>Actions</th></tr></thead>
              <tbody>{rows.map(i => {
                const selected = scoped.has(i.id)
                const open = () => openItem(i)
                const amount = estimate(i, unit)
                const readiness = review(i.spec)
                const label = readiness.score === null ? 'No score' : readiness.score + '%'
                return <tr key={i.id}>
                  <td>{bulkMode?<input type="checkbox" aria-label={'Select '+itemKey(i,prefix)} checked={picked.has(i.id)} onChange={e=>{const next=new Set(picked);if(e.target.checked)next.add(i.id);else next.delete(i.id);pick(next)}}/>:<input type="checkbox" checked={selected} onChange={() => toggle(i.id)} aria-label={'Include ' + i.title}/>}</td>
                  <td><button className="item" title={i.title} onClick={open}><small>{itemKey(i, prefix)}</small><span>{i.title}</span></button>
                    <small className="source-label">{[get(i,'type'),sourceLabel(i),get(i,'depends')&&'Needs '+get(i,'depends'),overlaps.has(i.id)&&'Child estimates used'].filter(Boolean).join(' / ')}</small></td>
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
                  <td><button className="guide-link" title="Open PriorityLab" aria-label={'Prioritize '+itemKey(i,prefix)} onClick={()=>go('PriorityLab',i.id)}>Score</button><button className="icon" aria-label={'Edit ' + i.title} onClick={open}><Pencil size={15}/></button></td>
                </tr>
              })}</tbody>
            </table>
          </div>
          {visible.length>50&&<div className="lab-row p-3 justify-center"><button disabled={!first} onClick={()=>move(first-50)}>Previous</button>{first+1}–{first+rows.length} of {visible.length}<button disabled={first+50>=visible.length} onClick={()=>move(first+50)}>Next</button></div>}
          {!visible.length && <div className="p-8 text-center">{items.length ? <>No matching items. <button onClick={clearFilters}>Clear filters</button></> : 'Your backlog is empty. Add an item to start planning.'}</div>}
        </section>
        </>}
        </Suspense>
      </main>
    </div>
    {samples && <Dialog title="Workspaces" close={close}>
      <div className="workspace-picker">
        <div className="current-workspace"><strong>{projectName}</strong><span><Check/>Current</span></div>
        <p>{project==='demo'?'Your demo changes stay here when you switch back.':'Try the employee portal demo in a separate backlog. Your saved work stays here.'}</p>
        <button className="primary" disabled={workspaceBusy} onClick={()=>{
          close()
          if(dirty)setDestination({screen:'Overview',switchProject:true})
          else switchSafely()
        }}>{project==='demo'?'Return to my workspace':'Open demo workspace'}<ChevronRight/></button>
        {workspaceBusy && <p role="status">{failed?'Close this window and retry saving to continue.':'Saving changes…'}</p>}
        <h3>Demo data in this workspace</h3>
        {canDelete ? <p>
          {samples.removed.length ? samples.removed.length+' sample '+(samples.removed.length===1?'item':'items')+'. ' : 'Only sample scenarios remain. '}
          Reset restores the originals. Delete removes the examples. Your own items and imports stay.
        </p> : <p>No demo data here. Reset demo data to bring back the original examples.</p>}
        {dirty && <p role="status">Finish or discard your {page==='PriorityLab'?'What-if edits':'import'} before changing demo data.</p>}
        <div className="sample-actions">
          <button disabled={dirty || workspaceBusy} onClick={()=>show('reset')}><RotateCcw/>Reset demo data</button>
          {canDelete && <button className="delete-samples" disabled={dirty || workspaceBusy} onClick={()=>show('clearDemo')}><Trash2/>Delete demo data</button>}
        </div>
      </div>
    </Dialog>}
    {modal==='bulk'&&<Dialog title={'Change priority for '+chosen.length+' items'} close={close}>
      <form autoComplete="off" onSubmit={e=>{
        e.preventDefault()
        const priority=new FormData(e.currentTarget).get('priority') as Item['priority']
        setData({...data,items:items.map(i=>picked.has(i.id)?{...i,priority}:i)})
        announce('Priority updated for '+chosen.length+' items.');pick(new Set());setBulkMode(false);close()
      }}>
        <p>Review all selected items, including those outside the current filter. This updates local priorities in every view. Original imported values stay available.</p>
        <div className="release-list">{chosen.map(i=><p key={i.id}>{itemKey(i,prefix)} — {i.title} ({i.priority})</p>)}</div>
        <label>New priority<select name="priority" defaultValue="" required><option disabled value="">Choose priority</option>{priorities.map(name=><option key={name}>{name}</option>)}</select></label>
        {actions('Apply priority')}
      </form>
    </Dialog>}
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
    {modal === 'item' && <Dialog title={editing ? 'Edit ' + itemKey(editing, prefix) : 'Add backlog item'} close={close} wide>
      <form autoComplete="off" onSubmit={submit}>
        <small>Only the title is required. You can add estimates and value later.</small>
        <label>Item title<input autoComplete="off" required pattern=".*\S.*" name="name" maxLength={500} defaultValue={editing?.title}/></label>
        <div className="item-notes"><label>Description<textarea autoComplete="off" name="description" rows={2} defaultValue={editing?.info?.description}/></label>
        <label>Notes<textarea autoComplete="off" name="notes" rows={2} defaultValue={editing?.info?.notes}/></label></div>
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
        <p>{resetting ? 'Restore the original sample items, requirements and release scenarios in ' : 'Remove demo data from '}<strong>{projectName}</strong> only.
          {!resetting && ' You can restore the originals with Reset demo data.'}</p>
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
            announce('Demo data '+(resetting?'reset':'deleted')+' in '+projectName+'.')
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
        const check=scopeChecks(items,s.scope)
        const selected=new Set(s.scope)
        const m = summarize(items,s,check)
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
            <dt>Dependency conflicts</dt><dd>{check.conflicts.length}</dd>
            <dt>Share of known backlog value</dt>
            <dd>{totalValue?valueShare(m.value, totalValue):'No scores'}</dd>
            <dt>Known value in scope</dt>
            <dd>{totalValue?valuePoints(m.value):'No scores'}
              {totalValue>0&&delta(m.value - stats.value, valuePoints)}
            </dd>
          </dl>
          <strong className={m.overloaded ? 'text-red-700' : ''}>{capacityStatus(m)}</strong>
          <details><summary>View scope ({m.count} {m.count === 1 ? 'item' : 'items'})</summary>
            {items.filter(item => selected.has(item.id)).map(item => {
              const amount = estimate(item, s.unit)
              return <p key={item.id}>{itemKey(item, prefix)} {item.title} ({check.excluded.has(item.id)?'Child estimates used':amount === undefined ? 'Estimate needed' : formatEffort(amount, s.unit)})</p>
            })}{!m.count && 'No items selected.'}
          </details>
        </div>
      })}
    </Dialog>}
    {destination&&<Dialog title="Leave this page?" close={()=>setDestination(undefined)}>
      <p>{page==='PriorityLab'?'Your temporary What-if edits':'Your unfinished import'} will be discarded. Saved items will stay in your backlog.</p>
      <footer><button onClick={()=>setDestination(undefined)}>Keep working</button>
        <button className="danger" onClick={()=>{if(destination.switchProject)switchSafely();else visit(destination.screen,destination.id);setDestination(undefined)}}>Discard and leave</button></footer>
    </Dialog>}
    {modal==='guide'&&<Dialog title="Quick Guide" close={close} wide>
      <WorkflowGuide open={screen=>{close();if(page!==screen)go(screen)}}/>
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
