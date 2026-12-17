// Catalog and detectGPUDevice() fallbacks from @mlc-ai/web-llm 0.2.89.
export const models=[
  {id:'Qwen2.5-0.5B-Instruct-q4f32_1-MLC',tier:'Lightweight',name:'Qwen2.5 0.5B',weights:277996288,vram:1060.2,size:'0.5'},
  {id:'Qwen2.5-1.5B-Instruct-q4f32_1-MLC',tier:'Balanced',name:'Qwen2.5 1.5B',weights:868547584,vram:1888.97,size:'1.5'},
]
export type Model=typeof models[number]
export const source=(model:Model)=>'https://huggingface.co/mlc-ai/'+model.id
export const minimum={maxBufferSize:268435456,maxStorageBufferBindingSize:134217728,maxComputeWorkgroupStorageSize:32768,maxStorageBuffersPerShaderStage:10}
export type Signals={
  secure:boolean; runtime:boolean; gpu:boolean; adapter?:boolean; limits?:Partial<typeof minimum>
  features?:string[]; memory?:number; processors?:number; free?:number; cached?:boolean; fallback?:boolean
}
export function classify(s:Signals,m:Model):{level:'SUPPORTED'|'LIMITED'|'UNSUPPORTED'|'UNKNOWN';reason:string}{
  if(!s.secure||!s.runtime||!s.gpu||s.adapter===false) return {level:'UNSUPPORTED',reason:!s.secure?'Use HTTPS or localhost.':!s.runtime?'Workers, WebAssembly and browser cache support are required.':!s.gpu?'WebGPU is not exposed by this browser.':'No WebGPU adapter available.'}
  for(const key of Object.keys(minimum) as (keyof typeof minimum)[]){
    const value=s.limits?.[key]
    if(value!==undefined&&value<minimum[key])return {level:'UNSUPPORTED',reason:key+' is below the WebLLM minimum.'}
  }
  if(!s.adapter||Object.keys(minimum).some(key=>s.limits?.[key as keyof typeof minimum]===undefined))return {level:'UNKNOWN',reason:'The adapter or required limits could not be inspected.'}
  if(s.free!==undefined&&!s.cached&&s.free<m.weights)return {level:'LIMITED',reason:'Estimated free storage is below the weight download size.'}
  if(s.fallback||(s.limits?.maxBufferSize??0)<2**30||(s.limits?.maxStorageBufferBindingSize??0)<2**30)return {level:'LIMITED',reason:'The adapter uses software rendering or reduced WebLLM buffer limits.'}
  return {level:'SUPPORTED',reason:'WebGPU and required runtime limits are present. Available GPU memory is unknown.'}
}
export function mayLoad(consent:boolean,s:Signals,m:Model){
  return consent && models.some(x=>x.id===m.id) && classify(s,m).level!=='UNSUPPORTED'
}
export async function cachedWeights(m:Model){
  if(!('caches' in globalThis)) return undefined
  try{
    if(!await caches.has('webllm/model'))return false
    const cache=await caches.open('webllm/model')
    const root=source(m)+'/resolve/main/'
    const manifest=await cache.match(root+'tensor-cache.json')
    if(!manifest)return false
    const {records}=await manifest.json()
    const keys=new Set((await cache.keys()).map(k=>k.url))
    return !!records.length && records.every((r:{dataPath:string})=>keys.has(new URL(r.dataPath,root).href))
  }catch{return undefined}
}
export async function detect(m:Model):Promise<Signals>{
  const nav=navigator as Navigator & {deviceMemory?:number}
  const out:Signals={secure:isSecureContext,runtime:typeof Worker!=='undefined'&&typeof WebAssembly!=='undefined'&&'caches' in globalThis,
    gpu:!!nav.gpu,processors:nav.hardwareConcurrency,memory:nav.deviceMemory}
  try{
    if(out.gpu){
      const adapter=await nav.gpu.requestAdapter({powerPreference:'high-performance'})
      out.adapter=!!adapter
      if(adapter){
        out.features=Array.from(adapter.features)
        out.fallback=adapter.info?.isFallbackAdapter
        const l=adapter.limits
        out.limits={maxBufferSize:l.maxBufferSize,maxStorageBufferBindingSize:l.maxStorageBufferBindingSize,
          maxComputeWorkgroupStorageSize:l.maxComputeWorkgroupStorageSize,maxStorageBuffersPerShaderStage:l.maxStorageBuffersPerShaderStage}
      }
    }
  }catch{out.adapter=undefined}
  try{
    const estimate=await nav.storage.estimate()
    if(estimate.quota!==undefined&&estimate.usage!==undefined)out.free=estimate.quota-estimate.usage
  }catch{/* optional */}
  out.cached=await cachedWeights(m)
  return out
}
