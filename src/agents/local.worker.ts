import type { MLCEngine } from '@mlc-ai/web-llm'
import { models } from './compat'
let engine:MLCEngine|undefined
let generating=false
const report=(type:string,data:object={})=>self.postMessage({type,...data})
const fatal=(err:unknown)=>report('error',{message:String(err).slice(0,320)})
// The WebLLM runtime unloads on device loss. Surface that signal even between turns.
const originalError=console.error
console.error=(...args:unknown[])=>{
  if(/device was lost/i.test(String(args[0]))) fatal('GPU device lost')
  originalError(...args)
}
self.onmessage=async({data})=>{
  try{
    if(data.type==='remove'){
      const sdk=await import('@mlc-ai/web-llm')
      const record=sdk.prebuiltAppConfig.model_list.find(m=>m.model_id===data.model)
      if(!record||!models.some(m=>m.id===data.model))throw Error('Unknown model')
      // SDK deletion may fetch an absent manifest. Delete only matching local URLs.
      for(const scope of ['webllm/model','webllm/config','webllm/wasm']){
        if(!await caches.has(scope))continue
        const cache=await caches.open(scope)
        for(const request of await cache.keys()){
          if(request.url.startsWith(record.model+'/')||request.url===record.model_lib) await cache.delete(request)
        }
      }
      report('removed')
    }else if(data.type==='load'){
      if(!data.consent||!models.some(m=>m.id===data.model))throw Error('Explicit consent and a supported model are required.')
      const sdk=await import('@mlc-ai/web-llm')
      if(!sdk.prebuiltAppConfig.model_list.some(m=>m.model_id===data.model))throw Error('Unsupported model')
      const start=performance.now()
      engine=await sdk.CreateMLCEngine(data.model,{initProgressCallback:r=>report('progress',{progress:r.progress,message:r.text})},{context_window_size:2048})
      const cached=await sdk.hasModelInCache(data.model).catch(()=>false)
      const loaded=performance.now()
      report('progress',{progress:1,message:'Initializing Browser AI. Running a local warm-up…'})
      const chunks=await engine.chat.completions.create({messages:[{role:'user',content:'Write the numbers one to six in English.'}],temperature:0,max_tokens:18,stream:true,stream_options:{include_usage:true}})
      let first=0, tokens=0, output='', finish=''
      for await(const part of chunks){
        const content=part.choices[0]?.delta.content
        if(content){ first ||= performance.now(); output+=content }
        finish=part.choices[0]?.finish_reason||finish
        tokens=part.usage?.completion_tokens??tokens
      }
      const end=performance.now()
      if(!output.trim()||!finish)throw Error('Warm-up produced no usable output.')
      report('ready',{cached,metrics:{initialization:loaded-start,first:first-loaded,generation:end-loaded,speed:tokens?1000*tokens/(end-loaded):null,finish}})
    }else if(data.type==='generate'&&engine&&!generating){
      generating=true
      const result=await engine.chat.completions.create({
        messages:[{role:'user',content:data.prompt}],temperature:0,max_tokens:150,
        response_format:{type:'json_object',schema:data.schema}
      })
      generating=false
      report('output',{raw:result.choices[0]?.message.content??''})
    }else throw Error('Model worker is unavailable or busy.')
  }catch(err){fatal(err)}
}
