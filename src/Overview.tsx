import {useState} from 'react'
import {Upload,Plus,Download} from 'lucide-react'
import {fromBackup} from './database'
import {prepareWorkspace} from './demoData'
import {download} from './files'
import {review} from './requirements'
import {summarize,capacityStatus} from './model'
import {get,names,relationIndex,type Props} from './schema'
import type {Item} from './model'

export function Overview({data,commit,go,edit,project,switchProject}:Props&{project:string;switchProject:()=>void}){
  const [message,set]=useState('')
  const plan=data.scenarios[data.active]
  return <div className="lab">
    <div className="lab-row"><div className="mr-auto"><h1>Overview</h1><p>Bring work together, check requirements and plan a release.</p></div>
      <button onClick={()=>edit()}><Plus/>Add item</button><button className="primary" onClick={()=>go('Smart Import')}><Upload/>Import Backlog</button></div>
    <div className="lab-grid tiles">
      <section><h2>Product Backlog</h2><b>{data.items.length}</b><p>Work items in this project</p><button className="guide-link" onClick={()=>go('Product Backlog')}>View backlog →</button></section>
      <section><h2>SpecProof</h2><b>{data.items.filter(i=>review(i.spec).complete).length}</b><p>Items with complete requirements</p><button className="guide-link" onClick={()=>go('SpecProof')}>Review requirements →</button></section>
      <section><h2>ScopeShift</h2><b>{plan.scope.length}</b><p>{plan.name} — {capacityStatus(summarize(data.items,plan))}</p><button className="guide-link" onClick={()=>go('ScopeShift')}>Review release →</button></section>
    </div>
    <section><div className="lab-row"><h2 className="mr-auto">Start with your own work</h2><button onClick={()=>go('PriorityLab')}>Open PriorityLab →</button></div><p>Enter one or more items by hand, paste a table or use an export from Jira. Only a title is required. Review changes before saving.</p>
      <div className="lab-row"><button onClick={()=>go('Smart Import',1)}>Enter work items manually</button><button onClick={()=>go('Smart Import',2)}>Paste table</button></div>
    </section>
    <section><h2>{project==='main'?'My workspace':'Synthetic demo project'}</h2>
      <p>Switching projects preserves your current backlog. Each project has its own demo data. Files and changes stay in this browser profile.</p>
      <div className="lab-row"><button onClick={switchProject}>{project==='main'?'Open demo project':'Return to my workspace'}</button>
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
  const children=relationIndex(items).parents.get(item.id)??[]
  return <details><summary>Source, relationships and additional fields</summary>
    {item.origin&&<p>{item.origin.system} {item.origin.instance} / {item.origin.date} / Batch {item.origin.batch}</p>}
    <p>Children — {children.map(i=>i.title).join(', ')||'None'}</p>
    {Object.entries(item.info??{}).map(([k,v])=><p key={k}><strong>{names[k]??k}</strong> — {v}</p>)}
    {item.origin&&<details><summary>Imported values and local changes</summary>
      {Object.entries(item.origin.baseline).map(([k,v])=><p key={k}>{item.origin?.columns[k]??k} — {v} {get(item,k)!==v?'(edited locally)':''}</p>)}
      <pre>{JSON.stringify(item.origin.raw,null,2)}</pre></details>}
  </details>
}
