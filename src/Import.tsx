import {useEffect,useMemo,useRef,useState} from 'react'
import {Upload,Plus,Table2,ClipboardPaste,ArrowRight} from 'lucide-react'
import {Dialog} from './Dialog'
import {csv,download,type Book,type Grid} from './files'
import {examples} from './samples'
import {names,uid,get,groups,type Props,type Settings,type Template,type Values} from './schema'
import {priorities} from './model'
import {blankSettings,conflicts,fingerprint,norm,suggest,templateMatch,defaultValue} from './mapping'
import {applyImport,fieldKey,plan,strategies,undoImport,valueKey,type Options,type Result} from './importer'

const steps=['Source','Analysis','Fields','Values','Validation','Preview','Summary']
const manual=['Title','Description','External ID','Issue type','Priority','Story points','Business value','Acceptance criteria']
const extra=['Reach','Impact','Confidence','Effort','Status','Parent','Labels','Is blocked by']
const blank=()=>[...manual,...extra].map(()=>'')
const labels:Values={...names,skip:'Ignore column',custom:'Keep as custom field'}
const delimiters:Values={'':'Automatic',',':'Comma',';':'Semicolon','\t':'Tab'}
const statuses=['All fields','Automatically mapped','Needs review','Unmapped','Conflicts']
const pick=(data:Grid,n:number)=>data[n]??[]
function saveExample(file:string){
  if(file!=='semicolon.csv')return download(file,examples[file])
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([examples[file].map(r=>r.join(';')).join('\r\n')]))
  a.download=file;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
export function Importer({data,commit,go,start,draftChanged}:Props&{start?:number}){
  const [step,move]=useState(0),[mode,select]=useState(start===1?'Manual entry':start===2?'Paste table':'File')
  const [manualRows,setManual]=useState<Grid>([blank()]),[more,expand]=useState(false),[paste,type]=useState('')
  const [titlesOnly,plain]=useState(false)
  const [file,setFile]=useState<File>(),[book,show]=useState<Book>(),[name,setName]=useState('')
  const [error,warn]=useState(''),[busy,wait]=useState(''),[sample,demo]=useState('jira.csv')
  const worker=useRef<Worker|null>(null)
  useEffect(()=>()=>worker.current?.terminate(),[])
  const [settings,configure]=useState(blankSettings)
  const [template,useTemplate]=useState<Template>()
  const [fields,map]=useState<string[]>([]),[edited,mark]=useState<number[]>([])
  const [filter,filterBy]=useState(statuses[0]),[query,search]=useState(''),[details,all]=useState(false)
  const [strategy,choose]=useState(strategies[0]),[choices,decide]=useState<Values>({}),[confirmed,trust]=useState(false)
  const [changes,correct]=useState<Record<number,string[]>>({}),[editing,edit]=useState<number>()
  const [page,turn]=useState(0),[only,setOnly]=useState(false),[templateName,rename]=useState('')
  const [valuesPage,valuesTurn]=useState(0)
  const [batch]=useState(uid),[date]=useState(()=>new Date().toISOString())
  const [report,setReport]=useState<Result[]>()
  const unfinished=step!==6&&(step>0||!!paste.trim()||manualRows.some(row=>row.some(v=>v.trim())))
  useEffect(()=>{draftChanged(unfinished);return ()=>draftChanged(false)},[unfinished,draftChanged])
  const [trail,setTrail]=useState<number[]>([])
  function jump(n:number){
    setTrail(n>step?[...trail,step]:trail.filter(v=>v<n))
    move(n);warn('');turn(0);valuesTurn(0);setOnly(false);window.scrollTo(0,0)}
  function set(p:Partial<Settings>){configure({...settings,...p})}
  const sheet=book?.sheets.find(sh=>sh.name===settings.sheet)??book?.sheets[0]
  const headers=useMemo(()=>{
    if(!sheet)return []
    const width=Math.max(0,...sheet.rows.slice(settings.header).map(r=>r.length))
    return Array.from({length:width},(_,i)=>pick(sheet.rows,settings.header)[i]||'Column '+(i+1))
  },[sheet,settings.header])
  const rows=useMemo(()=>sheet?.rows.slice(settings.header+1).map((r,i)=>changes[i]??r)??[],[sheet,settings.header,changes])
  const templates=data.templates??[]
  const best=templateMatch(headers,templates,settings)
  const suggestions=useMemo(()=>suggest(headers,rows,template),[headers,rows,template])
  const collisions=conflicts(fields)
  const state=(j:number)=>collisions[j]?4:!fields[j]?2:fields[j]==='skip'&&!edited.includes(j)?3:edited.includes(j)?0:suggestions[j]?.level==='Medium'?2:1
  const counts=statuses.map((_,k)=>fields.filter((_,i)=>!k||state(i)===k).length)
  const ready=!!rows.length&&fields.includes('title')&&!counts[2]&&!counts[4]
  function resetMappings(h:string[],r:Grid,s:Settings,t?:Template){
    const auto=suggest(h,r,t)
    map(auto.map(a=>a.level==='Low'||a.level==='Medium'?'':a.field||'skip'))
    useTemplate(t);mark([]);filterBy(statuses[0]);search('');decide({});trust(false)
    configure(t?{...t.settings,header:s.header,sheet:s.sheet,delimiter:s.delimiter,encoding:s.encoding}:s)
  }
  function analyze(b:Book,source:string,kind:string,sheetName='',header?:number,sourceSettings?:Settings){
    const sh=b.sheets.find(x=>x.name===sheetName)??b.sheets[0]
    const n=header??Math.max(0,sh.rows.findIndex(r=>r.some(c=>c.trim())))
    const width=Math.max(0,...sh.rows.slice(n).map(r=>r.length))
    const h=Array.from({length:width},(_,i)=>sh.rows[n]?.[i]||'Column '+(i+1))
    const jira=h.some(x=>/^(issue key|issue id|work item key)$/.test(norm(x)))&&h.some(x=>norm(x)==='summary')
    const s={...blankSettings(),system:kind|| (jira?'Jira':'Spreadsheet'),...sourceSettings,header:n,sheet:sh.name,encoding:b.encoding,delimiter:b.delimiter}
    const match=templateMatch(h,templates,s)
    show(b);setName(source);correct({});jump(1)
    resetMappings(h,sh.rows.slice(n+1),s,match?.score===1&&(s.instance||!h.some(x=>/^custom\s*field\s*\d+/i.test(x)))?match.t:undefined)
  }
  function cancel(){worker.current?.terminate();worker.current=null;wait('')}
  async function parseFile(f:File,delimiter='',encoding=''){
    cancel();warn('')
    if(!/\.(csv|tsv|xlsx)$/i.test(f.name)||f.size>5242880){warn('Use CSV, TSV or XLSX up to 5 MB. Save older XLS files as XLSX first.');return}
    const w=new Worker(new URL('./parse.worker.ts',import.meta.url),{type:'module'})
    worker.current=w
    const timeout=setTimeout(()=>{if(worker.current===w){cancel();warn('Analysis timed out. Use a smaller file.')}},30000)
    function finish(){clearTimeout(timeout);cancel()}
    w.onerror=()=>{finish();warn('Could not read the file. Try a smaller CSV.')}
    w.onmessage=({data})=>{
      if(worker.current!==w)return
      finish()
      if(data.error)warn(data.error)
      else{setFile(f);analyze(data.book,f.name,'')}
    }
    wait('Analyzing file locally…')
    try{const bytes=await f.arrayBuffer();if(worker.current===w)w.postMessage({bytes,xlsx:/\.xlsx$/i.test(f.name),delimiter,encoding},[bytes])}
    catch{finish();warn('Unable to open this file.')}
  }
  function selectSource(){
    try{
      setFile(undefined)
      if(mode==='Manual entry')analyze({sheets:[{name:'Manual',rows:[[...manual,...extra],...manualRows]}],encoding:'Unicode',delimiter:''},'Manual entry','Manual')
      else if(titlesOnly){
        const titles=paste.split(/\r?\n/).map(x=>x.trim()).filter(Boolean)
        if(titles.length>5000)throw Error('Use up to 5,000 titles per import.')
        analyze({sheets:[{name:'List',rows:[['Title'],...titles.map(t=>[t])]}],encoding:'Unicode',delimiter:''},'Pasted titles','Manual')
      }else analyze(csv(paste,paste.includes('\t')?'\t':''),'Pasted table','')
    }catch(e){warn(String(e))}
  }
  function identify(next:Settings){
    const match=templateMatch(headers,templates,next)
    resetMappings(headers,rows,{...next,values:{},ignore:[]},match?.score>=0.75&&!!next.instance?match.t:undefined)
  }
  const opts:Options={headers,fields,rows,settings,batch,date,strategy,choices,confirmed}
  const results=useMemo(()=>step===6?report??[]:ready&&step>=1?plan(data,opts):[],
    [data,ready,step,report,headers,rows,fields,settings,strategy,choices,confirmed])
  const bad=results.filter(r=>r.errors.length),included=results.filter(r=>!r.excluded)
  const possible=results.filter(r=>r.warnings.some(w=>w.startsWith('Possible'))||r.errors.some(e=>e.startsWith('Duplicate')))
  const filtered=only?results.filter(r=>r.errors.length||r.warnings.length):results
  const mappings=useMemo(()=>fields.map((f,j)=>{
    if(!['priority','status','type','moscow','unit','custom'].includes(f))return []
    const k=fieldKey(f,headers[j],j)
    return [...new Set(rows.map(r=>r[j]?.trim()).filter(Boolean))].map(v=>({k,v,id:valueKey(k,v)}))
  }).flat(),[fields,headers,rows])
  async function confirmImport(){
    if(!ready||bad.length||!included.length||busy)return
    wait('Saving locally…')
    try{await commit(applyImport(data,results,opts,name,template?.name??''));setReport(results);jump(6)}
    catch(e){warn(String(e))}finally{wait('')}
  }
  function saveTemplate(){
    const t={id:uid(),name:templateName.trim(),settings,headers:fingerprint(headers),fields}
    void commit({...data,templates:[t,...templates]}).then(()=>{useTemplate(t);rename('')}).catch(e=>warn(String(e)))
  }
  const summary=<div className="lab-row numbers">{['New','Updated','Unchanged','Excluded'].map(k=><span key={k}>{k} <b>{results.filter(r=>r.status===k).length}</b></span>)}
    <span>Potential duplicates <b>{possible.length}</b></span><span>Errors <b>{bad.reduce((n,r)=>n+r.errors.length,0)}</b></span><span>Warnings <b>{results.reduce((n,r)=>n+r.warnings.length,0)}</b></span></div>
  const mappingButton=(i:number,f:string)=>{map(fields.map((x,j)=>i===j?f:x));mark([...edited,i]);decide({})}
  const strategyPanel=<div className="lab-row">
    <label>Import strategy<select value={strategy} onChange={e=>{choose(e.target.value);decide({})}}>{strategies.map(x=><option key={x}>{x}</option>)}</select></label>
    {!!possible.length&&!settings.instance&&<label><input type="checkbox" checked={confirmed} onChange={e=>trust(e.target.checked)}/> I confirm matching IDs come from the same source</label>}
    {results.some(r=>r.conflicts.length>0)&&<label>Local conflicts<select value={choices.all??''} onChange={e=>decide({...choices,all:e.target.value})}><option value="">Review individually</option><option value="local">Keep local values</option><option value="source">Use imported values</option></select></label>}
  </div>
  return <div className="lab">
    <div><h1>Smart Import</h1><p>Files stay in your browser. Review the preview before saving. Leaving this page discards an unfinished import.</p></div>
    <div className="lab-row stages">{steps.map((k,j)=><button key={k} className={j===step?'active':''} aria-current={j===step?'step':undefined} disabled={j>=step||step===6||!!busy} onClick={()=>jump(j)}>{j+1}. {k}</button>)}</div>
    {error&&<p className="warning" role="alert">{error}</p>}
    {busy&&<div role="status" className="lab-row"><progress/>{busy}{worker.current&&<button onClick={cancel}>Cancel</button>}</div>}
    <fieldset disabled={!!busy} className="lab">
    {step===0&&<section>
      <h2>How would you like to add work items?</h2>
      <p>Choose File for Jira or Excel exports, Manual entry to type tasks, or Paste table for spreadsheet rows and lists of titles.</p>
      <div className="lab-row">{['File','Manual entry','Paste table'].map((m,i)=>{const Icon=[Upload,Plus,ClipboardPaste][i];return <button key={m} aria-pressed={mode===m} onClick={()=>{select(m);warn('')}}><Icon/>{m}</button>})}</div>
      {mode==='File'?<div className="drop" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(e.dataTransfer.files[0])void parseFile(e.dataTransfer.files[0])}}>
        <Upload/><h2>Drop a CSV or Excel file here</h2><p>CSV, TSV or XLSX up to 5 MB. Up to 5,000 items, 150 columns and 200,000 cells.</p>
        <label className="file-pick">Choose file<input type="file" accept=".csv,.tsv,.xlsx" onChange={e=>{const f=e.target.files?.[0];if(f)void parseFile(f);e.target.value=''}}/></label>
        <small>Only saved cell values are read. Formulas, macros and external links are never run. Convert legacy XLS to XLSX first.</small>
      </div>:mode==='Manual entry'?<>
        <p>Only a title is required. Add one or several work items. Use a stable external ID if you plan to update them later.</p>
        {manualRows.map((row,n)=><div className="box" key={n}><div className="lab-row"><strong>Work item {n+1}</strong>{manualRows.length>1&&<button onClick={()=>setManual(manualRows.filter((_,i)=>i!==n))}>Remove</button>}</div>
          <div className="lab-grid">{[...manual,...(more?extra:[])].map((k,j)=><label key={k}>{k}{k==='Priority'?<select value={row[j]} onChange={e=>setManual(manualRows.map((r,i)=>n===i?r.map((x,a)=>a===j?e.target.value:x):r))}><option value="">Unassigned</option>{priorities.slice(0,-1).map(p=><option key={p}>{p}</option>)}</select>:
          <input autoComplete="off" value={row[j]} maxLength={k==='Title'?500:5000} onChange={e=>setManual(manualRows.map((r,i)=>n===i?r.map((x,a)=>a===j?e.target.value:x):r))}/>}</label>)}</div></div>)}
        <div className="lab-row"><button onClick={()=>setManual([...manualRows,blank()])}><Plus/>Add another item</button><button onClick={()=>expand(!more)}>{more?'Hide':'Show'} additional fields</button></div>
      </>:<>
        <label><input type="checkbox" checked={titlesOnly} onChange={e=>plain(e.target.checked)}/> One title per line, without a header</label>
        <label>{titlesOnly?'Paste or type your list of work items':'Paste rows with a header line from a spreadsheet, or paste CSV'}
          <textarea autoComplete="off" maxLength={2000000} rows={8} placeholder={titlesOnly?'Improve onboarding\nFix export errors':'Title\tStory points\tBusiness value\nImprove onboarding\t5\t80'} value={paste} onChange={e=>type(e.target.value)}/></label>
      </>}
      {mode!=='File'&&<button className="primary" onClick={selectSource} disabled={mode==='Paste table'?!paste.trim():!manualRows.some(r=>r.some(Boolean))}>Review items <ArrowRight/></button>}
      {mode==='File'&&<><details><summary>How to export your backlog from Jira</summary>
        <p>Open issue search or a saved filter. Select the items, narrow the list by project and check the results. In advanced search, replace ABC with your project key.</p>
        <pre>project = ABC ORDER BY Rank ASC{'\n'}project = ABC AND resolution = Unresolved ORDER BY Rank ASC</pre>
        <p>Open More actions and choose Export. Select CSV with current fields or all fields, download it and choose the file above. Jira Cloud, Data Center and individual configurations may use different labels.</p>
        <p>Include Issue key, Issue ID, Summary, Description, Issue type, Priority, Status, Story points, Parent, Epic Link, Sprint, Fix Version, Business value, Acceptance criteria and relevant custom fields. Incomplete exports work too. Exclude unnecessary sensitive data.</p>
      </details>
      <div className="lab-row"><button onClick={()=>saveExample('template.csv')}><Table2/>Download generic template</button>
        <label>Synthetic samples<select value={sample} onChange={e=>demo(e.target.value)}>{Object.keys(examples).slice(0,-1).map(f=><option key={f}>{f}</option>)}</select></label><button onClick={()=>saveExample(sample)}>Download sample</button></div></>}
    </section>}
    {step===1&&book&&<section>
      <h2>{name}</h2><p>{rows.filter(r=>r.some(x=>x.trim())).length} nonempty rows and {headers.length} columns. Likely source — {settings.system}. {book.encoding} {book.delimiter&&'/ '+delimiters[book.delimiter]}</p>
      {book.encoding==='windows-1252'&&<p className="caution">Check the text in the preview. If Cyrillic looks incorrect, choose Windows-1251.</p>}
      {fields.includes('effort')&&!settings.values.effortUnit&&rows.some(r=>r[fields.indexOf('effort')])&&<p className="caution">Effort has no confirmed unit. Choose Map values and units to use person-months for RICE.</p>}
      <div className="lab-row">
        {book.encoding==='XLSX'&&<label>Worksheet<select value={settings.sheet} onChange={e=>analyze(book,name,'',e.target.value)}>{book.sheets.map(sh=><option key={sh.name}>{sh.name}</option>)}</select></label>}
        <label>Header row<input autoComplete="off" type="number" min={1} max={sheet?.rows.length} value={settings.header+1} onChange={e=>analyze(book,name,'',settings.sheet,Math.max(0,+e.target.value-1))}/></label>
        {file&&book.encoding!=='XLSX'&&<>
          <label>Delimiter<select value={book.delimiter} onChange={e=>parseFile(file,e.target.value,book.encoding)}>{Object.entries(delimiters).map(([v,k])=><option key={k} value={v}>{k}</option>)}</select></label>
          <label>Encoding<select value={book.encoding} onChange={e=>parseFile(file,book.delimiter,e.target.value)}>{['utf-8','windows-1251','windows-1252'].map(k=><option key={k}>{k}</option>)}</select></label></>}
        <label>Source system<select value={settings.system} onChange={e=>identify({...settings,system:e.target.value})}>{['Jira','Spreadsheet','Manual'].map(k=><option key={k}>{k}</option>)}</select></label>
        <label>Source identifier<input autoComplete="off" value={settings.instance} placeholder="e.g. North team Jira" onChange={e=>identify({...settings,instance:e.target.value})}/></label>
      </div>
      <small>Reuse the same identifier on later imports. Changing source or parsing options resets field suggestions.</small>
      <div className="sheet"><table><thead><tr>{headers.map((h,j)=><th key={j}>{h}</th>)}</tr></thead><tbody>{rows.slice(0,3).map((r,n)=><tr key={n}>{headers.map((_,j)=><td key={j}>{r[j]?.slice(0,90)}</td>)}</tr>)}</tbody></table></div>
      {!rows.length&&<p className="warning">No data below this header. Choose a different row or file.</p>}
    </section>}
    {step>0&&step<=2&&<section>
      <h2>{counts[1]} automatically mapped, {counts[2]} to review, {counts[3]} unmapped, {counts[4]} conflicts</h2>
      {template&&<p>Applied template — {template.name}</p>}
      {best&&best.score>=0.5&&!template&&<p>Suggested template — {best.t.name}. Confirm the source before applying.</p>}
      {best&&best.score>=0.5&&<small>New columns — {headers.filter((_,i)=>!best.t.headers.includes(fingerprint(headers)[i])).join(', ')||'None'}. Removed or renamed — {best.t.headers.filter(k=>!fingerprint(headers).includes(k)).join(', ')||'None'}.</small>}
      {!fields.includes('title')&&<p className="warning">Map one column to Title to continue.</p>}
      {counts[2]+counts[4]>0&&<div className="unit-note" role="status">
        {step===1?'Open Review field mapping to continue. ':'Choose a destination for each flagged column, or ignore it. '}
        {counts[4]>0&&'Resolve columns that use the same destination. '}
        {step===2&&<button className="guide-link" onClick={()=>{filterBy(counts[4]?statuses[4]:statuses[2]);search('')}}>{counts[4]?'Show conflicts':'Show columns to review'}</button>}
      </div>}
      {ready&&step===1&&<p>The required fields are matched. Go straight to preview or review the mappings first.</p>}
      {step===1&&<div className="lab-row">
        <button onClick={()=>jump(2)}>Review field mapping</button>
        {ready&&<button onClick={()=>jump(3)}>Map values and units</button>}
        {ready&&<button className="primary" onClick={()=>jump(bad.length?4:5)}>{bad.length?'Review issues':'Go to preview'}<ArrowRight/></button>}
      </div>}
      {step===2&&<>
        <div className="lab-row">
          <label>Template<select value={template?.id??''} onChange={e=>resetMappings(headers,rows,{...settings,values:{},ignore:[]},templates.find(t=>t.id===e.target.value))}><option value="">Automatic suggestions</option>
            {templates.filter(t=>t.settings.instance===settings.instance&&t.settings.system===settings.system).map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
          <button onClick={()=>resetMappings(headers,rows,{...settings,values:{},ignore:[]})}>Reset suggestions</button>
          <label>Show<select value={filter} onChange={e=>filterBy(e.target.value)}>{statuses.map(k=><option key={k}>{k}</option>)}</select></label>
          <label>Search destinations<input autoComplete="off" type="search" value={query} onChange={e=>search(e.target.value)}/></label>
          <label><input type="checkbox" checked={details} onChange={e=>all(e.target.checked)}/> Expand all details</label>
        </div>
        <p>Confidence is based on field names and examples. Unmapped columns are skipped unless you choose to keep them.</p>
        <div className="sheet"><table><thead><tr><th>Source and sample</th><th>Destination</th><th>Confidence</th><th>Reason and validation</th></tr></thead>
          <tbody>{headers.map((h,j)=>({h,j,a:suggestions[j]})).filter(({j})=>filter===statuses[0]||state(j)===statuses.indexOf(filter)).sort((a,b)=>Number([2,4].includes(state(b.j)))-Number([2,4].includes(state(a.j)))).map(({h,j,a})=><tr key={j}>
            <td><b>{j+1}. {h}</b><small>{a.type} — {a.sample.slice(0,details?4:1).join(' / ').slice(0,details?350:60)}</small></td>
            <td><select aria-label={'Map '+h+' '+(j+1)} value={fields[j]} onChange={e=>mappingButton(j,e.target.value)}><option value="">Choose field</option>
              {Object.entries(labels).filter(([k,v])=>['custom','skip',fields[j]].includes(k)||v.toLowerCase().includes(query.toLowerCase())).map(([k,v])=><option value={k} key={k}>{v}</option>)}</select>
              {state(j)===2&&<button className="guide-link" onClick={()=>mappingButton(j,a.field)}>Accept {names[a.field]}</button>}</td>
            <td><span className={'badge '+([4,2].includes(state(j))?'pending':'')}>{collisions[j]?'Conflict':edited.includes(j)?'Confirmed':a.level}</span></td>
            <td>{collisions[j]?'Multiple columns target '+labels[fields[j]]+'. Change or ignore one.':a.reason}
              {!!a.alternatives.length&&<small>Alternatives — {a.alternatives.map(f=>names[f]).join(', ')}</small>}</td>
          </tr>)}</tbody></table></div>
      </>}
    </section>}
    {step===3&&<section>
      <h2>Review values and units</h2><p>Keep source labels or set your own. Statuses stay distinct. Story points are never converted to time.</p>
      <div className="lab-row">
        <label>Original and remaining estimates<select value={settings.unit} onChange={e=>set({unit:e.target.value})}><option value="">Keep as supplied</option>{['Seconds','Hours','Days'].map(v=><option key={v}>{v}</option>)}</select></label>
        <label>Effort unit<select value={settings.values.effortUnit??''} onChange={e=>set({values:{...settings.values,effortUnit:e.target.value}})}><option value="">Unknown</option>{['Person-months','Hours','Days','Story points'].map(v=><option key={v}>{v}</option>)}</select></label>
        <label>RICE confidence<select value={settings.confidence} onChange={e=>set({confidence:e.target.value})}><option value="Percent">0–100 percent</option><option value="Fraction">0–1 fraction</option></select></label>
      </div>
      <p>Remaining estimate takes precedence over original. One day is 8 hours. Exclusions apply to mapped status and issue type.</p>
      <div className="sheet"><table><thead><tr><th>Field</th><th>Source</th><th>Use this value</th><th>Include</th></tr></thead><tbody>
        {mappings.slice(valuesPage*50,valuesPage*50+50).map(({k,v,id})=>{
          const val=settings.values[id]??defaultValue(k,v),token=valueKey(k,val)
          const options=k==='priority'?priorities:k==='moscow'?groups:undefined
          const update=(x:string)=>set({values:{...settings.values,[id]:x}})
          return <tr key={id}><td>{names[k]??k}</td><td>{v}</td><td>{options?<select aria-label={'Map '+v} value={val} onChange={e=>update(e.target.value)}>
            {[...new Set([val,...options])].map(a=><option key={a}>{a}</option>)}</select>:<input autoComplete="off" aria-label={'Map '+v} value={val} onChange={e=>update(e.target.value)}/>}</td>
            <td>{['status','type'].includes(k)&&<input aria-label={'Include '+v} type="checkbox" checked={!settings.ignore.includes(token)} onChange={e=>set({ignore:e.target.checked?settings.ignore.filter(x=>x!==token):[...settings.ignore,token]})}/>}</td></tr>
        })}
      </tbody></table></div>
      {mappings.length>50&&<div className="lab-row"><button disabled={!valuesPage} onClick={()=>valuesTurn(valuesPage-1)}>Previous values</button>{valuesPage+1} / {Math.ceil(mappings.length/50)}<button disabled={(valuesPage+1)*50>=mappings.length} onClick={()=>valuesTurn(valuesPage+1)}>Next values</button></div>}
    </section>}
    {(step===4||step===5)&&<section>
      <h2>{step===4?'Check data quality':'Review changes before import'}</h2>
      <p>{name} — {settings.system} {settings.instance}. Scope selections will stay unchanged. Empty source fields leave existing values intact.</p>
      {summary}{strategyPanel}
      <div className="lab-row">
        <label><input type="checkbox" checked={only} onChange={e=>{setOnly(e.target.checked);turn(0)}}/> Show errors and warnings only</label>
        {!!bad.length&&<button onClick={()=>decide({...choices,...Object.fromEntries(bad.map(r=>[r.n,'skip']))})}>Exclude invalid rows</button>}
        <button onClick={()=>download('validation.csv',[['Row','Title','Action','Errors','Warnings','Information'],...results.map(r=>[String(settings.header+r.n+2),r.item.title,r.status,r.errors.join(' '),r.warnings.join(' '),r.info.join(' ')])])}>Download validation report</button>
      </div>
      {!!headers.some((_,i)=>fields[i]==='custom')&&<p>Preserved custom fields — {headers.filter((_,i)=>fields[i]==='custom').join(', ')}</p>}
      {only&&!filtered.length&&<p role="status">No errors or warnings found. Clear the checkbox to see all rows.</p>}
      {bad.length>0&&<p className="warning">Correct or exclude {bad.length} invalid rows before confirming.</p>}
      <div className="sheet"><table><thead><tr><th>Row</th><th>Work item</th><th>Result</th><th>Validation and changes</th><th>Decision</th></tr></thead>
      <tbody>{filtered.slice(page*40,page*40+40).map(r=><tr key={r.n}><td>{r.n+2+settings.header}</td><td>{get(r.item,'key')} {r.item.title||'Missing title'}<small>{r.item.priority} / {r.item.points??'—'} story points / Value {r.item.value??'—'}</small></td>
        <td>{r.status}</td><td>
          {r.errors.map((x,j)=><p key={j} className="problem">{x}</p>)}{r.warnings.map(x=><p key={x} className="caution">{x}</p>)}
          {!!r.conflicts.length&&!r.excluded&&r.conflicts.map(k=><label key={k}>{names[k]??k} — {r.before&&get(r.before,k)} → {r.before&&rows[r.n][fields.indexOf(k)]}
            <select value={choices[r.n+':'+k]??choices.all??''} onChange={e=>decide({...choices,[r.n+':'+k]:e.target.value})}><option value="">Choose</option><option value="local">Keep local</option><option value="source">Use imported</option></select></label>)}
          <details><summary>{r.before?'Before and after':'Item details'}</summary>
            {r.diff.map(k=><p key={k}><b>{names[k]??k}</b> {r.before&&(get(r.before,k)||'—')+' → '}{get(r.item,k)}</p>)}
            {r.info.map(x=><small key={x}>{x}</small>)}
          </details>
        </td><td><button className="guide-link" onClick={()=>edit(r.n)}>Correct row</button>
          <select aria-label={'Decision row '+(r.n+1)} value={choices[r.n]??''} onChange={e=>decide({...choices,[r.n]:e.target.value})}><option value="">By strategy</option>
            {r.candidate&&<option value="link">Match existing item #{r.candidate.id}</option>}
            <option value="accept">{r.before&&!r.candidate?'Accept update':'Add as new'}</option><option value="skip">Exclude</option></select></td>
      </tr>)}</tbody></table></div>
      {filtered.length>40&&<div className="lab-row"><button disabled={!page} onClick={()=>turn(page-1)}>Previous</button>{page+1} / {Math.ceil(filtered.length/40)}<button disabled={(page+1)*40>=filtered.length} onClick={()=>turn(page+1)}>Next</button></div>}
      {step===5&&<button className="guide-link" onClick={()=>jump(2)}>Review field and value mappings</button>}
    </section>}
    {editing!==undefined&&<Dialog title="Correct row" close={()=>edit(undefined)} wide><form autoComplete="off" onSubmit={e=>{
      e.preventDefault()
      const f=new FormData(e.currentTarget)
      correct({...changes,[editing]:headers.map((_,j)=>String(f.get('c'+j)??''))});edit(undefined)
    }}>
      {headers.map((h,j)=><label key={j}>{h} ({j+1})<textarea autoComplete="off" name={'c'+j} rows={1} defaultValue={rows[editing][j]}/></label>)}
      <footer><button className="primary">Save correction</button></footer>
    </form></Dialog>}
    {step>0&&step<6&&<div className="lab-row">
      <button onClick={()=>jump(trail.at(-1)??0)}>Back</button>
      {step===5&&!included.length&&<p role="status">No rows selected for import. Check your strategy and row decisions.</p>}
      {step>1&&step<5&&<button className="primary" disabled={!ready} onClick={()=>jump(step+1)}>Continue to {steps[step+1]}</button>}
      {step===5&&<button className="primary" disabled={!ready||!!bad.length||!included.length} onClick={confirmImport}>Confirm import</button>}
    </div>}
    {step===6&&<section>
      <h2>Import complete</h2>{summary}
      <p>Open Product Backlog to check the results. Choose PriorityLab to rank items or ScopeShift to plan a release. New items stay outside the release until you select them.</p>
      <div className="lab-row">{(['Product Backlog','PriorityLab','ScopeShift','Import History'] as const).map(k=><button key={k} onClick={()=>go(k)}>Open {k}</button>)}
        <button onClick={()=>go('PriorityLab',-1)}>Review incomplete data</button>
        <button onClick={()=>{if(confirm('Undo this import?')){try{void commit(undoImport(data,data.batches![0])).then(()=>go('Import History')).catch(e=>warn(String(e)))}catch(e){warn(String(e))}}}}>Undo import</button>
      </div>
      <p>Save column choices, value conversions, filters and file settings. Templates may include source labels. Avoid sensitive values.</p>
      <div className="lab-row"><label>Template name<input autoComplete="off" value={templateName} onChange={e=>rename(e.target.value)}/></label><button disabled={!templateName.trim()} onClick={saveTemplate}>Save mapping template</button></div>
      {template&&<p>Template — {template.name}</p>}
      <button className="primary" onClick={()=>go('Smart Import')}>Import another backlog</button>
    </section>}
    </fieldset>
  </div>
}

export function HistoryView({data,commit,go}:Props){
  const [error,warn]=useState('')
  return <div className="lab"><div className="lab-row"><h1>Import History</h1><button className="primary" onClick={()=>go('Smart Import')}>Import Backlog</button></div>
    <p>Review saved imports. Undo checks for later edits and release selections before removing any changes.</p>
    {error&&<p className="warning">{error}</p>}
    {!data.batches?.length&&<section>No imports yet. Import a file or enter work items manually to see the results here.</section>}
    {data.batches?.map(b=><section key={b.id}>
      <h2>{b.name} {b.undone?'(Undone)':''}</h2>
      <p>{new Date(b.date).toLocaleString('en-GB')} — {b.system} {b.instance} / {b.strategy} / {b.template||'No template'}</p>
      <p>{b.added} created, {b.updated} updated, {b.skipped} skipped, {b.warnings} warnings, {b.errors} errors</p>
      {!b.undone&&!!b.changes.length&&<button onClick={async()=>{
        if(!confirm('Undo this import? Later edits will be checked first.'))return
        try{
          let next
          try{next=undoImport(data,b)}catch(e){if(!confirm(String(e)))return;next=undoImport(data,b,true)}
          await commit(next);warn('')
        }catch(e){warn(String(e))}
      }}>Undo import</button>}
    </section>)}
  </div>
}

export function Templates({data,change,go}:Props){
  const [draft,set]=useState<Template>()
  const list=data.templates??[]
  const save=(templates:Template[])=>{change({...data,templates});set(undefined)}
  return <div className="lab"><div className="lab-row"><h1>Mapping Templates</h1><button className="primary" onClick={()=>go('Smart Import')}>Import Backlog</button></div>
    <p>Save a template after confirming an import. Reuse its source identifier for future files.</p>
    {!list.length&&<section><h2>No templates yet</h2><p>After importing a file, enter a template name on the Summary screen and choose Save mapping template. Next time you can reuse your column choices.</p></section>}
    {list.map(t=><section key={t.id}><h2>{t.name}</h2><p>{t.settings.system} {t.settings.instance} / {t.headers.length} columns</p>
      <div className="lab-row"><button onClick={()=>set(t)}>Edit template</button><button onClick={()=>save([...list,{...t,id:uid(),name:t.name+' copy'}])}>Duplicate</button>
        <button onClick={()=>{if(confirm('Delete this template?'))save(list.filter(x=>x!==t))}}>Delete</button></div></section>)}
    {draft&&<Dialog title="Edit template" close={()=>set(undefined)} wide><form autoComplete="off" onSubmit={e=>{e.preventDefault();save(list.map(x=>x.id===draft.id?draft:x))}}>
      <label>Name<input autoComplete="off" required value={draft.name} onChange={e=>set({...draft,name:e.target.value})}/></label>
      {draft.headers.map((h,j)=><label key={j}>{h}<select value={draft.fields[j]} onChange={e=>set({...draft,fields:draft.fields.map((v,i)=>i===j?e.target.value:v)})}>{Object.entries(labels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>)}
      <footer><button className="primary" disabled={!draft.fields.includes('title')||conflicts(draft.fields).some(Boolean)}>Save changes</button></footer>
    </form></Dialog>}
  </div>
}
