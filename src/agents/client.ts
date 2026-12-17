import { mayLoad, type Model, type Signals } from './compat.ts'
import type { BrowserProvider, languageTask } from './hybrid.ts'
export type Metrics={initialization:number;first:number;generation:number;speed:number|null;finish:string}

export class BrowserAIProvider implements BrowserProvider {
  modelId?:string
  private worker?:Worker
  private pending?:{resolve:(raw:string)=>void;reject:(reason:Error)=>void}
  private timer?:ReturnType<typeof setTimeout>
  private active=false
  private onFailure:(message:string)=>void
  private factory:()=>Worker
  constructor(onFailure:(message:string)=>void,factory=()=>new Worker(new URL('./local.worker.ts',import.meta.url),{type:'module'})){
    this.onFailure=onFailure
    this.factory=factory
  }
  load(model:Model,signals:Signals,consent:boolean,progress:(value:number,text:string)=>void,ready:(metrics:Metrics)=>void){
    if(!mayLoad(consent,signals,model))throw Error('Activation unavailable or not authorized.')
    this.dispose()
    this.modelId=model.id
    const worker=this.factory()
    this.worker=worker
    const fail=(reason:string)=>{
      if(worker!==this.worker)return
      this.dispose()
      this.onFailure(reason)
    }
    this.timer=setTimeout(()=>fail('Model initialization timed out.'),600000)
    worker.onerror=()=>fail('Worker or GPU initialization failed.')
    worker.onmessageerror=()=>fail('Worker communication failed.')
    worker.onmessage=({data})=>{
      if(worker!==this.worker)return
      if(data.type==='error')fail(data.message)
      if(data.type==='progress'){
        progress(data.progress,data.message)
        if(data.progress===1){
          clearTimeout(this.timer)
          this.timer=setTimeout(()=>fail('Initialization or warm-up timed out.'),90000)
        }
      }
      if(data.type==='ready'){clearTimeout(this.timer);this.active=true;ready(data.metrics)}
      if(data.type==='output'){
        clearTimeout(this.timer)
        this.pending?.resolve(data.raw)
        this.pending=undefined
      }
    }
    worker.postMessage({type:'load',model:model.id,consent})
  }
  generate(task:ReturnType<typeof languageTask>,timeout=60000){
    return new Promise<string>((resolve,reject)=>{
      if(!this.active||!this.worker||this.pending)return reject(Error('Model unavailable or busy.'))
      this.pending={resolve,reject}
      this.timer=setTimeout(()=>{
        this.dispose()
        this.onFailure('Local generation timed out.')
      },timeout)
      this.worker.postMessage({type:'generate',...task})
    })
  }
  dispose(){
    clearTimeout(this.timer)
    this.active=false
    this.worker?.terminate()
    this.worker=undefined
    this.pending?.reject(Error('Generation stopped.'))
    this.pending=undefined
  }
}
