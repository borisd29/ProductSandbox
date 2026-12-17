import { useEffect, useRef, useState } from 'react'
import { Cpu, Workflow } from 'lucide-react'
import { Dialog } from '../Dialog'
import { BrowserAIProvider, type Metrics } from './client'
import { cachedWeights, classify, detect, minimum, models, source, type Signals } from './compat'
import { readLocal, writeLocal } from './storage'

const descriptions={
  SUPPORTED:['Browser AI available','Your device appears compatible with on-device AI. Enable a local language model for more natural conversations. No API key or subscription is required. An initial model download is required.'],
  LIMITED:['Limited device compatibility','Your device may experience slower responses, increased memory usage or higher battery consumption when running Browser AI. Simulation Mode is recommended for a smoother experience. You can still try Browser AI.'],
  UNKNOWN:['Compatibility unknown','We cannot reliably estimate device performance. Keep Simulation active or try Browser AI manually. Initialization may fail.'],
  UNSUPPORTED:['Browser AI unavailable','Your current browser or device configuration does not support the required AI technology. You can continue using all simulation features.']
}
const prefs=()=>readLocal('preference',{remember:false,dismiss:false,index:0},p=>typeof p.remember==='boolean'&&typeof p.dismiss==='boolean'&&!!models[p.index])
export function useMode(onChange:(message:string)=>void){
  const [pref]=useState(prefs)
  const [remember,rememberSet]=useState(pref.value.remember)
  const [dismiss,hide]=useState(()=>{try{return pref.value.dismiss||sessionStorage.getItem('productsandbox.ai.dismissed')==='yes'}catch{return pref.value.dismiss}})
  const [index,choose]=useState(pref.value.index)
  const [signals,update]=useState<Signals>()
  const [version,refresh]=useState(0)
  const [modal,open]=useState('')
  const [error,warn]=useState('')
  const [metrics,ready]=useState<Metrics>()
  const [progress,setProgress]=useState<{amount:number;text:string}>()
  const [slowOk,accept]=useState(false)
  const [cacheMsg,cacheStatus]=useState('')
  const [removing,remove]=useState(false)
  const client=useRef<BrowserAIProvider|undefined>(undefined)
  const model=models[index]
  const loading=!!progress
  const report=signals&&classify(signals,model)
  const allowed=!!report&&report.level!=='UNSUPPORTED'
  const slow=metrics&&(metrics.first>5000||metrics.speed!==null&&metrics.speed<3)
  useEffect(()=>{
    let live=true
    update(undefined)
    const timer=setTimeout(()=>{
      if(live)update({secure:isSecureContext,gpu:!!navigator.gpu,runtime:typeof Worker!=='undefined'&&typeof WebAssembly!=='undefined'&&'caches' in globalThis})
    },8000)
    detect(model).then(v=>{clearTimeout(timer);if(live)update(v)})
    return ()=>{live=false;clearTimeout(timer)}
  },[model,version])
  useEffect(()=>()=>client.current?.dispose(),[])
  const [prefError,setPrefError]=useState(false)
  useEffect(()=>{
    if(dismiss)try{sessionStorage.setItem('productsandbox.ai.dismissed','yes')}catch{/* optional */}
    if(!pref.blocked)setPrefError(!writeLocal('preference',remember?{remember,dismiss,index}:{remember:false,dismiss:false,index:0}))
  },[remember,dismiss,index,pref])
  function stop(reason='Simulation Mode is now active.'){
    client.current?.dispose()
    client.current=undefined
    ready(undefined);setProgress(undefined);accept(false)
    onChange(reason)
    refresh(v=>v+1)
  }
  function failed(reason:string){
    const text='Browser AI encountered a technical issue. Your conversation and request data have been preserved. Simulation Mode is now active.'
    warn(text+' '+reason+' Check your connection, browser storage and GPU resources.')
    stop(text)
  }
  function activate(){
    if(!allowed||!signals||loading||metrics||client.current)return
    open('');warn('');hide(true);cacheStatus('')
    try{
      const current=new BrowserAIProvider(failed)
      client.current=current
      setProgress({amount:0,text:'Preparing the local runtime…'})
      current.load(model,signals,true,(amount,text)=>setProgress({amount,text}),m=>{
        setProgress(undefined);ready(m);refresh(v=>v+1)
        onChange('Browser AI Active — '+model.name+'. Business decisions remain rule-based.')
      })
    }catch(e){failed(String(e))}
  }
  async function clearCache(){
    open(''); remove(true)
    try{
      await new Promise<void>((resolve,reject)=>{
        const worker=new Worker(new URL('./local.worker.ts',import.meta.url),{type:'module'})
        const timer=setTimeout(()=>{worker.terminate();reject()},30000)
        function finish(ok:boolean){clearTimeout(timer);worker.terminate();if(ok)resolve();else reject()}
        worker.onmessage=e=>finish(e.data.type==='removed')
        worker.onerror=()=>finish(false)
        worker.postMessage({type:'remove',model:model.id})
      })
      if(await cachedWeights(model))throw Error()
      cacheStatus('Selected model cache cleared. App data is unchanged.')
    }catch{cacheStatus('Could not verify removal. Check browser storage permissions.')}
    finally{remove(false);refresh(v=>v+1);open('Models and compatibility')}
  }
  const action=error?'Retry Browser AI':report?.level==='SUPPORTED'?'Enable Browser AI':'Try Browser AI anyway'
  const status=loading?(progress.amount>=1?'Initializing Browser AI':'Downloading model'):metrics?'Browser AI Active — '+model.name:error?'Switched to Simulation':!report?'Checking compatibility':descriptions[report.level][0]
  const details=<>
    <p>{report?.reason}</p>
    {allowed&&<p>{report?.level==='SUPPORTED'?'Start with Lightweight to minimize the download and memory use.':'Simulation is recommended. Choose Lightweight if you want to try local inference.'}</p>}
    <p>Requires a secure context, WebGPU, WebAssembly, workers and Cache Storage. Both q4f32 models work without shader-f16.</p>
    <dl>{Object.entries(minimum).map(([k,v])=><div key={k}><dt>{k}</dt><dd>{signals?.limits?.[k as keyof typeof minimum]??'Unknown'} / min {v}</dd></div>)}</dl>
    <p>Adapter features — {signals?.features?.join(', ')||'Unknown'}</p>
    <p>Browser hints only — memory {signals?.memory?signals.memory+' GB':'unknown'}, logical processors {signals?.processors||'unknown'}, free storage {signals?.free===undefined?'unknown':Math.round(signals.free/1e6)+' MB'}. GPU memory is unknown. These details stay on this device.</p>
  </>
  const controls=<div className="agent-buttons">
    {allowed&&!metrics&&!loading&&<button className="compact primary" disabled={removing} onClick={()=>open('Enable Browser AI')}>{action}</button>}
    {loading?<button onClick={()=>stop('Loading cancelled. Simulation Mode is active.')}>Cancel loading</button>:
      metrics?<button className="compact" onClick={()=>{stop();open('')}}>Unload model and switch to Simulation</button>:
      <button className="compact" onClick={()=>{hide(true);warn('');open('')}}>Continue with Simulation</button>}
  </div>
  const panel=<>
    <div className={'agent-mode '+(metrics?'ai-active':'')}>
      {metrics?<Cpu/>:<Workflow/>}<strong>{metrics?status:'Simulation Mode'}</strong>
      {!metrics&&<span role="status">{status}</span>}
      {slow&&<span className="badge pending">Limited Performance</span>}
      <button className="compact ml-auto" onClick={()=>open('Models and compatibility')}>Manage models</button>
      {metrics&&<button className="compact" onClick={()=>stop()}>Switch to Simulation</button>}
    </div>
    {error&&<p className="warning" role="alert">{error}</p>}
    {loading&&<div className="unit-note"><progress max={1} value={progress.amount}/> {progress.text} <button className="compact" onClick={()=>stop()}>Cancel loading</button></div>}
    {slow&&!slowOk&&<div className="unit-note">Browser AI is running slowly on your device. You can continue using it or switch to Simulation Mode for faster responses.
      <button onClick={()=>accept(true)}>Continue with Browser AI</button></div>}
    {report&&!loading&&!metrics&&(!dismiss||error)&&<section className="agent-card mode-info">
      <p>{error?'Retry when ready, or choose the Lightweight model in Manage models.':descriptions[report.level][1]}</p>{controls}
      <button className="guide-link" onClick={()=>open('Models and compatibility')}>{allowed?'View technical details':'View compatibility requirements'}</button>
      {!allowed&&<button className="guide-link ml-3" onClick={()=>refresh(v=>v+1)}>Check compatibility again</button>}
      <label className="block"><input type="checkbox" checked={remember} onChange={e=>rememberSet(e.target.checked)}/> Remember my preference on this device</label>
    </section>}
    {(prefError||pref.blocked)&&<small>Model preferences could not be saved.</small>}
    {modal&&<Dialog title={modal} close={()=>open('')} wide>
      {modal==='Models and compatibility'?<div className="agent-stack">
        <label>Local model<select disabled={!!metrics||loading||removing} value={index} onChange={e=>{choose(+e.target.value);update(undefined);cacheStatus('')}}>
          {models.map((m,i)=><option key={m.id} value={i}>{m.tier} — {m.name}</option>)}</select></label>
        <p>{index?'More capacity for language interpretation, higher memory pressure.':'Recommended starting model for lower memory use. May miss nuanced requests.'} Unload before switching models.</p>
        <p>{model.id} / {report?.level??'Checking'} / {status}</p>
        <p>Weights only ≈ {Math.round(model.weights/1e6)} MB plus runtime and tokenizer. WebLLM catalog GPU memory estimate {model.vram} MB. Weight cache — {signals?.cached===undefined?'unknown':signals.cached?'present':'missing or partial'}. Offline use is not guaranteed.</p>
        <a href={source(model)} target="_blank" rel="noreferrer">MLC model source</a>
        <a href={'https://huggingface.co/Qwen/Qwen2.5-'+model.size+'B-Instruct'} target="_blank" rel="noreferrer">Qwen model card and Apache 2.0 license</a>
        {metrics&&<p>Local warm-up — initialization {Math.round(metrics.initialization)} ms, first token {Math.round(metrics.first)} ms, generation {Math.round(metrics.generation)} ms, {metrics.speed?.toFixed(1)??'unknown'} tokens/s including startup, finish {metrics.finish}.</p>}
        {controls}
        <label><input type="checkbox" checked={remember} onChange={e=>rememberSet(e.target.checked)}/> Remember model and dismissed prompts. Always ask before loading.</label>
        <div className="agent-buttons">
          <button className="compact" onClick={()=>refresh(v=>v+1)}>Check compatibility again</button>
          <button className="compact" disabled={!!metrics||loading||removing} onClick={()=>open('Remove cached model?')}>Remove cached model files</button>
        </div>
        {cacheMsg&&<small>{cacheMsg}</small>}{details}
      </div>:modal==='Enable Browser AI'?<>
        <p>{model.name} — about {Math.round(model.weights/1e6)} MB of weights plus supporting files from Hugging Face and GitHub. {report?.reason}</p>
        <p>The model will be downloaded to your browser and executed locally. This may consume significant bandwidth, storage, memory and battery. Your conversations are not sent to an AI inference API.</p>
        <p>Missing assets may download again. Activation includes a short local warm-up.</p>
        <footer><button onClick={()=>open('')}>Cancel</button><button className="primary" onClick={activate}>Download and enable</button></footer>
      </>:<>
        <p>Remove cached files for {model.name} only? Another download may be required.</p>
        <footer><button onClick={()=>open('')}>Cancel</button><button className="danger" onClick={clearCache}>Remove files</button></footer>
      </>}
    </Dialog>}
  </>
  return {panel,client:metrics?client.current:undefined,model,stop,failed}
}
