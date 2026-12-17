import {PageHeading, ImportButton} from './PageHeading'
import {useState} from 'react'
import {Plus,Download,Layers,ArrowRight,ListChecks,FileCheck2,ClipboardList} from 'lucide-react'
import {fromBackup} from './database'
import {prepareWorkspace} from './demoData'
import {download} from './files'
import {review} from './requirements'
import {defaults,rate} from './scoring'
import {summarize,formatUsage,capacityStatus,formatEffort,itemKey} from './model'
import {get,names,scopeChecks,relationIndex,type Props} from './schema'
import type {Item} from './model'

export function Overview({data,commit,go,edit,project,projectName}:Props&{project:string;projectName:string}){
  const [message,set]=useState('')
  const plan=data.scenarios[data.active]
  const checks=scopeChecks(data.items,plan.scope)
  const stats=summarize(data.items,plan,checks)
  const latest=data.batches?.[0]
  const prefs=data.preferences??defaults
  const method=prefs.framework??'RICE'
  const incomplete=data.items.filter(i=>rate(i,method,prefs).missing.length)
  const gaps=data.items.filter(i=>!review(i.spec).complete)
  const scope=new Set(plan.scope)
  const selectedGaps=gaps.filter(i=>scope.has(i.id))
  const next=selectedGaps[0]??gaps[0]
  const samples=data.items.filter(i=>i.sampleId&&!i.origin).length
  const total=data.items.length
  return <div className="lab">
    <PageHeading title="Overview" description="Review your backlog, requirements and release plan.">
      <button onClick={()=>edit()}><Plus/>Add item</button>
      <ImportButton go={go} primary/>
    </PageHeading>
    {!!total&&<>
      <section className="home-release">
        <div className="lab-row"><div className="mr-auto"><small>Active release in ScopeShift</small><h2>{plan.name}</h2></div>
          <button onClick={()=>go('ScopeShift')}><Layers/>Review release</button></div>
        <div className="lab-row"><strong className="mr-auto">{stats.effort} of {formatEffort(stats.capacity,plan.unit)} planned {stats.missing.length?'(partial estimate)':'('+formatUsage(stats.percent)+' used)'}</strong>
          <span className={'badge '+(stats.overloaded?'over':stats.missing.length?'pending':'')}>{capacityStatus(stats)}</span></div>
        <div className="gauge"><div className={stats.overloaded?'danger':''} style={{width:Math.min(100,stats.percent)+'%'}}/></div>
        <p>{stats.count} of {total} items selected. {stats.missing.length?'Workload includes estimated items only.':stats.overloaded?'Reduce scope or increase capacity before committing.':'Try a new scenario to compare a different selection.'}</p>
        {!!checks.conflicts.length&&<button className="guide-link" onClick={()=>go('ScopeShift')}>Review dependency conflicts ({checks.conflicts.length}) <ArrowRight/></button>}
        {!!checks.excluded.size&&<small>Selected children replace {checks.excluded.size} parent estimate(s).</small>}
        {!!stats.missing.length&&<button className="guide-link" onClick={()=>edit(stats.missing[0])}>Estimate {itemKey(stats.missing[0],data.prefix)} ({stats.missing.length} missing) <ArrowRight/></button>}
      </section>
      <div className="lab-grid home-steps">
        <section><small><ClipboardList/>Product Backlog</small><h2>{total} {total===1?'item':'items'}</h2>
          <p>{samples?samples+' sample '+(samples===1?'item is':'items are')+' included. Manage demo data from '+projectName+' at the top right.':'Edit titles, priorities and estimates here. Changes carry across all releases.'}</p>
          <button className="guide-link" onClick={()=>go('Product Backlog')}>View backlog <ArrowRight/></button></section>
        <section><small><ListChecks/>PriorityLab</small><h2>{total-incomplete.length} of {total} ready for {method}</h2>
          <p>{incomplete.length?incomplete.length+' of '+total+' items need inputs for '+method+'. Fill the gaps or choose another framework.':'All items have the inputs for '+method+'. Compare results before selecting work.'}</p>
          <button className="guide-link" onClick={()=>go('PriorityLab',incomplete.length?-1:undefined)}>{incomplete.length?'Review missing inputs':'Open PriorityLab'} <ArrowRight/></button></section>
        <section><small><FileCheck2/>SpecProof</small><h2>{gaps.length} needing review</h2>
          <p>{next?selectedGaps.length+' in the active release. Start with '+itemKey(next,data.prefix)+'.':'All checklist and story checks pass. Confirm the requirements with your team.'}</p>
          <button className="guide-link" onClick={()=>go('SpecProof',next?.id)}>Review requirements <ArrowRight/></button></section>
      </div>
    </>}
    <section className="activity"><div className="lab-row"><div className="mr-auto"><h2>Latest import</h2>
      {latest?<p>{latest.name} {latest.undone?'(undone)':''} — {new Date(latest.date).toLocaleString('en-GB')}. Created {latest.added}, updated {latest.updated}, skipped {latest.skipped}, warnings {latest.warnings}.</p>:<p>No imports recorded in this project.</p>}</div>
      <button onClick={()=>go(latest?'Import History':'Smart Import')}>{latest?'Review import history':'Try a sample file'} <ArrowRight/></button></div></section>
    <section><h2>{total?'Add several items':'Start your backlog'}</h2><p>Use Add item for one task. For a list, enter titles, paste from a spreadsheet or choose Import Backlog for a file.</p>
      <div className="lab-row"><button onClick={()=>go('Smart Import',1)}>Enter work items manually</button><button onClick={()=>go('Smart Import',2)}>Paste table</button></div>
    </section>
    <section><h2>Backup and restore</h2>
      <p>Changes are saved in this browser. Download a backup before switching devices or clearing site data. Restoring a backup replaces the open project.</p>
      <div className="lab-row">
        <button onClick={()=>download('productsandbox.json',{version:1,workspace:data})}><Download/>Back up project</button>
        <label className="file-pick">Restore backup<input type="file" accept=".json" onChange={async e=>{
          const file=e.target.files?.[0];e.target.value=''
          if(!file)return
          try{
            if(file.size>50000000)throw Error('Backup exceeds 50 MB.')
            const next=fromBackup(await file.text())
            if(!confirm('Replace this project with '+next.items.length+' items from the backup?'))return
            await commit(prepareWorkspace(project,next));set('Backup restored.')
          }catch(err){set(String(err))}
        }}/></label>
      </div>{message&&<p role="status">{message}</p>}
    </section>
  </div>
}
export function SourceDetails({item,items}:{item:Item;items:Item[]}){
  const graph=relationIndex(items)
  const children=graph.parents.get(item.id)??[]
  const blockers=graph.needs.get(item.id)??[]
  return <details><summary>Source, relationships and additional fields</summary>
    {item.origin&&<p>{item.origin.system} {item.origin.instance} / {item.origin.date} / Batch {item.origin.batch}</p>}
    {!!blockers.length&&<p><strong>Required first</strong> — {blockers.map(ref=>ref+' ('+(graph.resolve(item,ref)?.title??'unknown or ambiguous')+')').join(', ')}</p>}
    <p>Children — {children.map(i=>i.title).join(', ')||'None'}</p>
    {Object.entries(item.info??{}).map(([k,v])=><p key={k}><strong>{names[k]??k}</strong> — {v}</p>)}
    {item.origin&&<details><summary>Imported values and local changes</summary>
      {Object.entries(item.origin.baseline).map(([k,v])=><p key={k}>{item.origin?.columns[k]??k} — {v} {get(item,k)!==v?'(edited locally)':''}</p>)}
      <pre>{JSON.stringify(item.origin.raw,null,2)}</pre></details>}
  </details>
}
