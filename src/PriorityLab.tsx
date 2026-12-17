import {useEffect,useMemo,useState} from 'react'
import {ArrowUpDown,SlidersHorizontal,Upload} from 'lucide-react'
import {Dialog} from './Dialog'
import {itemKey,type Item,type Workspace} from './model'
import {get,groups,names,put,type Props,type Preferences} from './schema'
import {review} from './requirements'
import {csv,download} from './files'
import {Charts,Configure,guides,ReleaseDialog} from './LabTools'
import {activeModel,defaults,inputs,invalid,label,methods,options,ranked,readiness,scoreInput,type Method,type Rating} from './scoring'

const show=(r:Rating)=>r.category??(r.score===undefined?'Incomplete':String(+r.score.toFixed(4)))
const rank=(r:Rating)=>r.rank?'#'+r.rank:r.category??'Incomplete'
const proofLabel=(i:Item)=>{const r=review(i.spec);return r.score===null?'Unassessed':r.score+'%'}
function advice(list:Rating[]){
  const positions=list.flatMap(r=>r.rank?[r.rank]:[])
  const notes=[]
  if(positions.length>1&&Math.max(...positions)<=3)notes.push('Consistently top 3')
  if(positions.length>1&&Math.max(...positions)-Math.min(...positions)>=3)notes.push('Ranks differ by 3+')
  if(list.some(r=>r.missing.length))notes.push('Incomplete')
  if(list[4].category==='Quick Wins'||list[4].category==='Major Projects')notes.push(list[4].category)
  return notes.join(', ')||'—'
}
export function PriorityLab(props:Props&{incomplete:boolean}){
  const {data,go,change,edit}=props
  const [method,choose]=useState<Method>(data.preferences?.framework??'RICE')
  const [query,search]=useState(''),[filter,setFilter]=useState(props.incomplete?'Incomplete':'All items')
  const [sort,order]=useState('Priority order'),[selected,select]=useState<number[]>([])
  const [dialog,open]=useState(''),[hidden,hide]=useState<string[]>([]),[page,move]=useState(0)
  const [objective,aim]=useState('Best coverage')
  const [message,warn]=useState('')
  const [simulation,simulate]=useState<Workspace>(),[undo,remember]=useState<Workspace>()
  const [comparison,compare]=useState(false)
  const active=simulation??data,p=active.preferences??defaults
  const temporary=!!simulation&&simulation!==data
  useEffect(()=>{props.draftChanged(temporary);return ()=>props.draftChanged(false)},[temporary,props.draftChanged])
  const columns=inputs(method,p)
  const [bulkField,target]=useState(''),[source,map]=useState(''),[bulk,set]=useState('')
  const [error,problem]=useState('')
  const [format,file]=useState('CSV')
  const current=columns.includes(bulkField)?bulkField:columns[0]
  function chooseMethod(next:Method){
    choose(next);move(0);hide([]);compare(false)
    if(!simulation)change({...data,preferences:{...p,framework:next}})
  }
  const all=useMemo(()=>methods.map(m=>ranked(active.items,m,p)),[active.items,p])
  const index=methods.indexOf(method)
  const list=all[index]
  const baseline=useMemo(()=>ranked(data.items,method,data.preferences??defaults),[data,method])
  const before=new Map(baseline.map(r=>[r.item.id,r]))
  const maps=all.map(rows=>new Map(rows.map(r=>[r.item.id,r])))
  const stats=all.map(readiness)
  const max=Math.max(...stats.map(s=>s.complete))
  const bestCoverage=methods[stats.findIndex(s=>s.complete===max)]
  const recommendation=objective==='Best coverage'?stats.findIndex(s=>s.complete===max):['Growth','Experiments','Cost of delay','Release commitments','Quick wins','Strategic goals'].indexOf(objective)
  const close=()=>{open('');warn('')}
  const apply=(w:Workspace)=>{
    if(simulation)simulate(w)
    else change(w)
    remember(active)
  }
  function update(items:Item[]){apply({...active,items})}
  function write(id:number,k:string,v:string){
    update(active.items.map(i=>i.id===id?scoreInput(i,k,v):i))
  }
  function toggle(id:number){select(selected.includes(id)?selected.filter(x=>x!==id):[...selected,id])}
  const filtered=list.filter(({item:i,missing})=>{
    if(![i.title,itemKey(i,data.prefix),get(i,'key'),get(i,'status')].join(' ').toLowerCase().includes(query.toLowerCase()))return false
    switch(filter){
      case 'Incomplete':return !!missing.length
      case 'Ready':return !missing.length
      case 'Selected':return selected.includes(i.id)
      case 'Review later':return !!i.reviewLater?.length
      case 'Requirements gaps':return !review(i.spec).complete
      case 'High priority':return ['High','Critical'].includes(i.priority)
      default:return true
    }
  })
  if(sort==='Title')filtered.sort((a,b)=>a.item.title.localeCompare(b.item.title))
  if(sort==='Reverse order')filtered.reverse()
  if(sort==='Business value')filtered.sort((a,b)=>(b.item.value??-1)-(a.item.value??-1))
  const start=Math.min(page,Math.max(0,Math.ceil(filtered.length/50)-1))*50
  const visible=filtered.slice(start,start+50)
  const included=list.filter(r=>selected.includes(r.item.id))
  const chosen=selected.length?included:filtered
  const fieldOptions=[...new Set(active.items.flatMap(i=>Object.keys(i.info??{})))].filter(k=>!['description','criteria','notes'].includes(k))
  const methodTitle=method==='RICE'&&p.ricePoints?'Adapted RICE (story points)':method==='Weighted'?activeModel(p).name:method
  function bulkEdit(){
    if(!included.length)return
    const values=new Map<number,string>()
    for(const {item} of included){
      const v=source==='priority'&&current==='moscow'?bulk:source?get(item,source):bulk.trim().replace(',','.')
      if(!v&&source)continue
      const issue=invalid(current,v,p)
      if(issue){warn(item.title+' — '+issue);return}
      values.set(item.id,v)
    }
    if(!values.size){warn('No matching source values.');return}
    if(!confirm('Set '+label(current,p)+' for '+values.size+' selected items? This replaces previous values.'))return
    update(active.items.map(i=>values.has(i.id)?scoreInput(i,current,values.get(i.id)!):i));close()
  }
  function exportRows(){
    const table=[['Jira key','Item ID','Title','Original priority','Method',...columns.map(k=>label(k,p)),'Score','Rank','Category','Missing','Story points','Hours','Business value','Requirements readiness','Explanation',...methods.map(m=>m+' rank or category')],
      ...chosen.map(r=>{const i=r.item;return [get(i,'key'),itemKey(i,data.prefix),i.title,get(i,'jiraPriority'),methodTitle,
        ...columns.map(k=>get(i,k)),String(r.score??''),String(r.rank??''),r.category??'',r.missing.join(', '),get(i,'points'),get(i,'hours'),get(i,'value'),proofLabel(i),r.explain,...maps.map(m=>rank(m.get(i.id)!))]})]
    download((simulation?'what-if':'priorities')+'.'+format.toLowerCase(),format==='JSON'?{settings:p,table}:table)
  }
  const shown=columns.filter(k=>!hidden.includes(k))
  const showResult=method!=='MoSCoW'||!shown.includes('moscow')
  function paste(text:string,n:number,k:string){
    const rows=csv(text,'\t').sheets[0].rows
    const changes=new Map<number,Item>()
    for(const [j,row] of rows.entries()){
      const item=filtered[start+n+j]?.item
      if(!item||row.length+shown.indexOf(k)>shown.length){problem('Pasted values exceed the visible fields or rows.');return}
      let next=item
      for(const [a,cell] of row.entries()){
        const col=shown[shown.indexOf(k)+a],v=cell.trim().replace(',','.')
        if(v&&invalid(col,v,p)){problem('Invalid '+label(col,p)+' for '+item.title);return}
        next=scoreInput(next,col,v)
      }
      changes.set(item.id,next)
    }
    if(confirm('Apply pasted values to '+changes.size+' items?'))update(active.items.map(i=>changes.get(i.id)??i))
  }
  return <div className="lab">
    <div className="lab-row"><div className="mr-auto"><h1>PriorityLab</h1><p>Choose a scoring method, fill in the missing inputs and select work for a release.</p></div>
      <button onClick={()=>go('Smart Import')}><Upload/>Import Backlog</button>
      <button className="primary" onClick={()=>compare(!comparison)}><ArrowUpDown/>{comparison?'Edit scores':'Compare frameworks'}</button>
    </div>
    <section>
      <div className="lab-row">
        <label>Framework<select value={method} onChange={e=>chooseMethod(e.target.value as Method)}>{methods.map(m=><option key={m}>{m}</option>)}</select></label>
        <button onClick={()=>open('settings')}><SlidersHorizontal/>Settings</button>
        <button aria-pressed={!!simulation} onClick={()=>{simulate(simulation?undefined:data);remember(undefined)}}>{simulation?'Discard what-if':'What-if mode'}</button>
        <button disabled={!undo} onClick={()=>{if(undo){if(simulation)simulate(undo);else change(undo);remember(undefined)}}}>Undo last edit</button>
        <div className="ml-auto"><b>{stats[index].complete} of {list.length} ready for {methodTitle}</b><progress className="block" max={100} value={stats[index].percent??0}/></div>
      </div>
      <div className="box">
        <strong>{guides[method][0]}</strong>
        <p>{guides[method][1]}</p>
        <details><summary>How do I fill in these fields?</summary><p>{guides[method][2]}</p>
          <p>Enter or click outside a field to save. Use What-if mode to try edits without saving them. Select rows before applying changes.</p>
        </details>
        {!!stats[index].incomplete&&filter!=='Incomplete'&&<button className="guide-link" onClick={()=>{setFilter('Incomplete');search('');move(0)}}>Show items with missing inputs ({stats[index].incomplete})</button>}
      </div>
      {method==='RICE'&&p.ricePoints&&<p className="caution">Adapted RICE divides by story points. Compare only with other estimates on this scale.</p>}
      {list.length>0&&stats[index].complete===0&&max>0&&<div className="unit-note">
        No items have all the inputs for {methodTitle}. {bestCoverage} can use the data you have.
        <button className="guide-link ml-2" onClick={()=>{chooseMethod(bestCoverage);setFilter('All items');search('')}}>Use {bestCoverage} ({max} ready)</button>
      </div>}
      <details><summary>Which prioritization framework should I use?</summary>
        <label>Decision objective<select value={objective} onChange={e=>aim(e.target.value)}>{['Best coverage','Growth','Experiments','Cost of delay','Release commitments','Quick wins','Strategic goals'].map(x=><option key={x}>{x}</option>)}</select></label>
        <p>{max||objective!=='Best coverage'?methods[recommendation]+' — '+(objective==='Best coverage'?'most complete inputs in the backlog. ':guides[methods[recommendation]][0]):'Start by adding business value and story points for the matrix.'}</p>
        <div className="lab-grid">{methods.map((m,j)=><div className="box" key={m}><strong>{m} — {stats[j].percent??0}% ready</strong>
          <p>{stats[j].complete} ready, {stats[j].incomplete} incomplete</p>
          <small>{inputs(m,p).map(k=>label(k,p)+' '+all[j].filter(r=>!!get(r.item,k)).length+'/'+list.length).join(', ')}</small>
          {guides[m].map(t=><p key={t}>{t}</p>)}
          <button onClick={()=>{chooseMethod(m);setFilter('Incomplete')}}>Review missing inputs</button>
        </div>)}</div>
      </details>
      {simulation&&<div className="box">
        <strong>What-if preview — edits are temporary until applied. Leaving PriorityLab discards them.</strong>
        <p>Ranks use the full backlog. A change to another item can also move this item. Select rows to keep their inputs. Settings apply to the entire backlog.</p>
        {JSON.stringify(p)!==JSON.stringify(data.preferences??defaults)&&<details><summary>Changed settings</summary><pre>{JSON.stringify({before:data.preferences??defaults,after:p},null,2)}</pre></details>}
        <div className="lab-row">
          <button onClick={()=>{simulate(data);remember(undefined)}}>Reset simulation</button>
          <button onClick={()=>{if(confirm('Apply selected item edits and all changed scoring settings? Other temporary edits will be discarded.')){
            const edited=new Map(included.map(r=>[r.item.id,r.item]))
            remember(data);change({...data,preferences:p,items:data.items.map(i=>edited.get(i.id)??i)});simulate(undefined)
          }}}>Apply selected changes ({selected.length}) and settings</button>
        </div>
      </div>}
    </section>
    <section>
      <div className="lab-row">
        <label>Search backlog<input autoComplete="off" type="search" value={query} onChange={e=>{search(e.target.value);move(0)}}/></label>
        <label>Filter<select value={filter} onChange={e=>{setFilter(e.target.value);move(0)}}>{['All items','Incomplete','Ready','Selected','Review later','Requirements gaps','High priority'].map(k=><option key={k}>{k}</option>)}</select></label>
        <label>Sort<select value={sort} onChange={e=>order(e.target.value)}>{['Priority order','Title','Reverse order','Business value'].map(k=><option key={k}>{k}</option>)}</select></label>
        <button onClick={()=>select(filtered.map(r=>r.item.id))}>Select all {filtered.length} results</button><button disabled={!selected.length} onClick={()=>select([])}>Clear ({selected.length})</button>
      </div>
      <small role="status">Showing {filtered.length} of {list.length} items. {included.length>0&&<>Selected {included.length} across all pages, including {included.filter(r=>!filtered.includes(r)).length} outside this filter. </>}Scroll across the table to see all fields.</small>
      <div className="lab-row">
        <button disabled={!selected.length} onClick={()=>{map('');set('');open('bulk')}}>Bulk edit</button>
        <button className="primary" disabled={!included.length||!!simulation} onClick={()=>open('release')}>Send to ScopeShift ({included.length})</button>
        <select aria-label="Export format" value={format} onChange={e=>file(e.target.value)}><option>CSV</option><option>XLSX</option><option>JSON</option></select>
        <button disabled={!chosen.length} onClick={exportRows}>Export {selected.length?'selected':'filtered'} ({chosen.length})</button>
      </div>
      {simulation ? <small>Apply or discard your what-if changes before sending items to ScopeShift.</small> :
        !included.length && <small>Select items in the table to add them to a ScopeShift release.</small>}
      {comparison?<p>Ranks compare positions within each framework. Ties share a rank. Categories remain unranked. A gap of three or more ranks is highlighted.</p>:
      <details><summary>Columns and editing tips</summary>
        <p>Tab moves to the next field. Enter commits a number. Paste cells from a spreadsheet into a numeric field. Empty values remain incomplete. Bulk edit can also copy a field from imported data.</p>
        <div className="lab-row">{columns.map(k=><label key={k}><input type="checkbox" checked={!hidden.includes(k)} onChange={e=>hide(e.target.checked?hidden.filter(x=>x!==k):[...hidden,k])}/>{label(k,p)}</label>)}</div>
      </details>}
      {message&&<p role="alert" className="problem">{message}</p>}
      {!filtered.length?<div className="box">{list.length?<><p>{filter==='Incomplete'&&!stats[index].incomplete?'All items have the inputs for this method.':'No items match your search and filter.'}</p><button onClick={()=>{search('');setFilter('All items');move(0)}}>Show all items</button></>:<><p>Your backlog is empty. Add an item before scoring.</p><button onClick={()=>edit()}>Add item</button></>}</div>:
      <div className="sheet" tabIndex={0} role="region" aria-label="Scoring table"><table><thead><tr><th>Selected</th><th>Work item</th>
        {comparison?<><th>Jira priority</th>{methods.map(m=><th key={m}>{m}</th>)}<th>Highlights</th></>:<>
          {showResult&&<th>Result</th>}{shown.map(k=><th key={k} title={activeModel(p).criteria.find(c=>c.id===k)?.description||guides[method][2]}>{k==='moscow'?'MoSCoW category':label(k,p)}</th>)}
          <th>{method==='MoSCoW'?'What this means':method==='Value vs Effort'?'Quadrant and gaps':'Calculation and gaps'}</th><th>Review later</th>
        </>}<th>SpecProof</th></tr></thead><tbody>
        {visible.map((r,n)=>{
          const i=r.item,old=before.get(i.id)!,key=itemKey(i,data.prefix),ratings=maps.map(m=>m.get(i.id)!)
          const ready=review(i.spec)
          return <tr key={i.id} className={selected.includes(i.id)?'picked':''}>
            <td><input aria-label={'Select '+key} type="checkbox" checked={selected.includes(i.id)} onChange={()=>toggle(i.id)}/></td>
            <td><small>{key} {get(i,'key')!==key&&get(i,'key')}</small><button className="guide-link" disabled={!!simulation} onClick={()=>edit(i)}>{i.title}</button></td>
            {comparison?<><td>{get(i,'jiraPriority')||'—'}</td>{ratings.map((a,j)=><td key={j}>{rank(a)}</td>)}<td className="caution">{advice(ratings)}</td></>:<>
              {showResult&&<td><strong>{r.rank?'#'+r.rank+' / ':''}{show(r)}</strong>
                {simulation&&<small>Before {rank(old)} ({show(old)}) → {rank(r)}</small>}</td>}
              {shown.map(k=>{
                const v=get(i,k),opts=options(k,p),name=label(k,p)+' for '+key
                return <td key={k}>
                  {opts?<select aria-label={name} value={v} onChange={e=>write(i.id,k,e.target.value)}><option value="">Choose</option>
                    {[...new Set([...opts,...(v?[v]:[])])].map(a=><option key={a}>{a}</option>)}</select>:
                    <input autoComplete="off" key={i.id+k+v} aria-label={name} type="text" inputMode="decimal" defaultValue={v}
                      onPaste={e=>{const text=e.clipboardData.getData('text');if(/[\t\n]/.test(text)){e.preventDefault();try{paste(text,n,k)}catch(e){problem(String(e))}}}}
                      onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}}
                      onBlur={e=>{const x=e.target.value.trim().replace(',','.');if(x===v)return
                        const issue=x&&invalid(k,x,p)
                        if(issue){problem(name+' — '+issue+'. The previous value was kept.');e.target.value=v;return}
                        problem('');write(i.id,k,x)
                      }}/>}
                  {k==='effort'&&v&&get(i,'effortUnit')!=='Person-months'&&<button className="guide-link" onClick={()=>write(i.id,k,v)}>Confirm person-months</button>}
                  {simulation&&get(old.item,k)!==v&&<small>Was {get(old.item,k)||'empty'}</small>}
                </td>
              })}
              <td>{method==='MoSCoW'
                ? <>{!r.category&&<strong>Incomplete. </strong>}{r.explain}</>
                : <details><summary>{r.missing.length
                  ? r.missing.length+(r.missing.length===1?' gap':' gaps')
                  : method==='Value vs Effort'?'How this is classified':'Formula'}</summary>{r.explain}</details>}
              </td>
              <td><input aria-label={'Review later '+key} type="checkbox" checked={i.reviewLater?.includes(method)??false}
                onChange={e=>update(active.items.map(x=>x.id===i.id?{...i,reviewLater:e.target.checked?[...i.reviewLater??[],method]:i.reviewLater?.filter(v=>v!==method)}:x))}/></td>
            </>}
            <td><button className="guide-link" onClick={()=>go('SpecProof',i.id)}>{proofLabel(i)}</button>
              {!i.spec?.criteria.length&&<small>No acceptance criteria</small>}
              {!ready.complete&&(['High','Critical'].includes(i.priority)||r.rank&&r.rank<=3)&&<small className="caution">Priority item with gaps</small>}</td>
          </tr>
        })}
      </tbody></table></div>}
      {filtered.length>50&&<div className="lab-row"><button disabled={!start} onClick={()=>move(start/50-1)}>Previous</button>{start+1}–{Math.min(filtered.length,start+50)} of {filtered.length}<button disabled={start+50>=filtered.length} onClick={()=>move(start/50+1)}>Next</button></div>}
    </section>
    {!comparison&&<Charts rows={filtered} data={active} method={method} selected={selected} toggle={toggle} assign={(id,v)=>write(id,'moscow',v)} p={p}/>}
    {dialog==='settings'&&<Configure method={method} p={p} close={close} save={preferences=>apply({...active,preferences})}/>}
    {dialog==='release'&&<ReleaseDialog {...props} ids={included.map(r=>r.item.id)} close={close}/>}
    {dialog==='bulk'&&<Dialog title={'Update '+included.length+' selected items'} close={close}><div className="lab">
      <label>Destination<select value={current} onChange={e=>{target(e.target.value);set('');map('')}}>{columns.map(k=><option key={k} value={k}>{label(k,p)}</option>)}</select></label>
      <label>Value source<select value={source} onChange={e=>map(e.target.value)}><option value="">Enter one value</option>
        {[...new Set(['points','value','priority',...fieldOptions])].map(k=><option key={k} value={k}>{names[k]??k}</option>)}</select></label>
      {!source||source==='priority'&&current==='moscow'?<label>{source?'Map all selected priorities ('+[...new Set(included.map(r=>r.item.priority))].join(', ')+') to':'Value'}{options(current,p)?<select value={bulk} onChange={e=>set(e.target.value)}><option value="">Choose</option>{options(current,p)?.map(a=><option key={a}>{a}</option>)}</select>:<input autoComplete="off" value={bulk} onChange={e=>set(e.target.value)}/>}</label>:
      <p>Use each item’s source value as entered. No unit conversion is performed. Blank source cells are skipped. Verify the destination scale first.</p>}
      {error&&<p role="alert" className="problem">{error}</p>}
      <button className="primary" onClick={bulkEdit}>Review bulk change</button></div></Dialog>}
  </div>
}
