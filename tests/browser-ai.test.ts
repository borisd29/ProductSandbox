import test from 'node:test'
import assert from 'node:assert/strict'
import { classify, minimum, models, mayLoad } from '../src/agents/compat.ts'
import { BrowserAIProvider } from '../src/agents/client.ts'
import { turn, validateAI } from '../src/agents/hybrid.ts'
import { context, start, step } from '../src/agents/engine.ts'

const model=models[0]
const signals={secure:true,runtime:true,gpu:true,adapter:true,limits:{...minimum,maxBufferSize:2**30,maxStorageBufferBindingSize:2**30}}
test('mocked adapter levels and consent gates do not depend on optional memory hints',()=>{
  assert.equal(classify(signals,model).level,'SUPPORTED')
  for(const s of [{gpu:false},{secure:false},{adapter:false},{runtime:false},{limits:{maxBufferSize:8}}]){
    assert.equal(mayLoad(true,{...signals,...s},model),false)
  }
  assert.equal(classify({...signals,limits:undefined},model).level,'UNKNOWN')
  assert.equal(classify({...signals,free:2},model).level,'LIMITED')
  assert.ok(mayLoad(true,{...signals,free:2},model))
  assert.equal(mayLoad(false,signals,model),false)
})
test('untrusted structured output cannot authorize, invent fields, IDs or quantities',()=>{
  for(const raw of ['no','{"intent":"approve"}','{"intent":"execute"}','{"intent":"edit","price":"300"}','{"intent":"edit","product":"Unknown"}','{"intent":"edit","quantity":"22"}','{"intent":"edit","quantity":"0"}']){
    assert.equal(validateAI(raw,'I need 2 Figma licenses',context(start())),undefined)
  }
  assert.equal(step(start(),{text:'hello',ai:{intent:'approve',fields:{}}}).done.length,0)
})
test('mocked browser interpretation keeps provenance across mode changes and rejected outputs',async()=>{
  const s=await turn(start(),'2 Figma',{generate:async()=>'{"intent":"edit","product":"Figma","quantity":"2"}'})
  const t=await turn(s,'Product Design',{generate:async()=>'invalid'})
  const next=await turn(t,'for our designers')
  assert.equal(next.fields.product,'Figma')
  assert.equal(next.fields.department,'Product Design')
  assert.equal(next.messages.filter(m=>m.source==='Browser AI').length,1)
  assert.ok(next.messages.some(m=>m.source==='System notification'))
  assert.equal(next.messages.at(-1)?.source,'Rule-based simulation')
})
function mock(){
  const failures:string[]=[]
  const worker={terminate(){},postMessage(){},onerror(){},onmessage(_e:{data:object}){}}
  const client=new BrowserAIProvider(reason=>failures.push(reason),()=>worker as unknown as Worker)
  return {worker,client,failures}
}
test('mock initialization failure, GPU loss and worker crashes release resources',()=>{
  for(const error of ['GPU lost','QuotaExceededError','crash']){
    const {client,worker,failures}=mock()
    assert.throws(()=>client.load(model,signals,false,()=>{},()=>{}))
    client.load(model,signals,true,()=>{},()=>{})
    if(error==='crash') worker.onerror()
    else worker.onmessage({data:{type:'error',message:error}})
    assert.equal(failures.length,1)
  }
})
test('mock generation timeout and user stop reject work and ignore late outputs',async()=>{
  for(const stop of [false,true]){
    const {client,worker,failures}=mock()
    client.load(model,signals,true,()=>{},()=>{})
    worker.onmessage({data:{type:'ready'}})
    const result=client.generate({schema:'',prompt:''},5)
    if(stop)client.dispose()
    await assert.rejects(result)
    worker.onmessage({data:{type:'output',raw:'late'}})
    assert.equal(failures.length,stop?0:1)
  }
})
