import { useState } from 'react'
import { Dialog } from '../Dialog'
import { download } from './storage'
import { measures, probes, type Comparison } from './comparison'

export function ComparisonView({reports,active,run,running,stop,count}:{reports:Comparison[];active?:string;run:()=>void;running:boolean;stop:()=>void;count:number}){
  const [confirm,ask]=useState(false)
  const [when,pick]=useState('')
  const report=reports.find(r=>r.when===when)??reports[0]
  return <section className="agent-card">
    <h2>Browser AI comparison</h2>
    <p>Run {probes.length} synthetic procurement prompts through both providers. This small sample is illustrative. Only validated local outputs count toward Browser AI results. The same rules process both interpretations.</p>
    {!active&&<small>Enable a model in Manage models to compare local inference with Simulation.</small>}
    {running?<button className="mt-3" onClick={stop}>Stop evaluation ({count}/{probes.length})</button>:
      <button className="mt-3" disabled={!active} onClick={()=>ask(true)}>Evaluate Browser AI</button>}
    {confirm&&<Dialog title="Run local evaluation?" close={()=>ask(false)}>
      <p>Six model calls on {active} may take several minutes and use significant GPU, memory and battery resources. Only sample prompts will run. Stopping unloads the model.</p>
      <footer><button onClick={()=>ask(false)}>Cancel</button><button className="primary" disabled={!active} onClick={()=>{ask(false);pick('');run()}}>Start evaluation</button></footer>
    </Dialog>}
    {report&&<>
      <label>Comparison history<select value={report.when} onChange={e=>pick(e.target.value)}>{reports.map(r=><option key={r.when}>{r.when}</option>)}</select></label>
      <p>{report.model} / {report.status}</p>
      <div className="lab-metrics">{(['baseline','actual'] as const).map(key=><div key={key}>
        <strong>{key==='baseline'?'Simulation':'Browser AI'}</strong>
        <dl>{Object.entries(measures(report.rows,key)).map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      </div>)}</div>
      {report.rows.map(r=><details key={r.probe.input}><summary>{r.actual.pass?'Pass':'Fail'} — {r.probe.input} ({r.ms} ms)</summary><pre>{JSON.stringify(r,null,2)}</pre></details>)}
      <button className="compact mt-3" onClick={()=>download('comparison',report)}>Export comparison JSON</button>
    </>}
  </section>
}
