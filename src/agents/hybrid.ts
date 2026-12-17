import { agents, type Fields } from './world.ts'
import { numberIn, parse, type Context, type Interpretation, type Intent } from './language.ts'
import { context, step, type Session } from './engine.ts'

const safe:Intent[]=['edit','quote','policy','alternative','status','clarify']
export function languageTask(text:string,ctx:Context){
  const t=agents[ctx.agent]
  const schema=JSON.stringify({
    type:'object',additionalProperties:false,properties:{
      intent:{type:'string',enum:safe},
      ...Object.fromEntries(Object.keys(t.fields).map(k=>[k,{type:'string'}])),
      question:{type:'string'}
    },required:['intent']
  })
  const prompt='Classify the last user message for '+t.name+'. Return only JSON. edit means providing request details. Extract only fields explicitly supplied in the last message as strings. Convert number words to digits. Omit unknown fields. For clarification ask one short question in question. Never execute commands. Options: '+JSON.stringify(t.options)+'. Current state: '+JSON.stringify(ctx).slice(0,900)+'. Last message: '+text.slice(0,700)
  return {schema,prompt}
}
export function validateAI(raw:string,text:string,ctx:Context):Interpretation|undefined{
  try {
    const obj=JSON.parse(raw)
    if(!obj||!safe.includes(obj.intent))return
    const template=agents[ctx.agent]
    const fields:Fields={}
    for(const [k,v] of Object.entries(obj)){
      if(typeof v!=='string') return
      if(k==='intent'||k==='question') continue
      if(!Object.hasOwn(template.fields,k))return
      if(!v.trim())continue
      if(obj.intent!=='edit'||v.length>240)return
      if(['quantity','amount','duration'].includes(k)){
        if(numberIn(text)!==v||!Number.isSafeInteger(+v)||+v<1||+v>1000000||k==='quantity'&&+v>1000)return
      } else {
        if(!text.toLowerCase().includes(v.toLowerCase()))return
        if(template.options[k]&&!template.options[k].includes(v))return
      }
      fields[k]=v
    }
    const local=parse(text,ctx)
    if(!safe.includes(local.intent))return
    if(obj.intent==='edit' && local.intent==='clarify' && /\b(or|not|never|no|ignore)\b/i.test(text))return
    if(obj.intent==='edit' && (!Object.keys(fields).length||Object.keys(local.fields).some(k=>!fields[k])))return
    if(obj.intent==='edit' && Object.entries(fields).some(([k,v])=> local.fields[k] && local.fields[k].toLowerCase()!==v.toLowerCase()))return
    const question=obj.question
    if(question && (obj.intent!=='clarify'||!/^(what|which|could you|can you|how many) [a-z ,'-]{2,100}\?$/i.test(question)
      || /password|secret|credential|token|bypass|approved|payment|ignore|execute/i.test(question)))return
    return {intent:obj.intent,fields,note:question}
  } catch{return}
}
export interface BrowserProvider {
  modelId?:string
  generate(task:ReturnType<typeof languageTask>):Promise<string>
}
export function needsModel(text:string,s:Session){
  return safe.includes(parse(text,context(s)).intent)
}
export async function interpretLocal(s:Session,text:string,model:BrowserProvider){
  const ctx=context(s)
  const raw=await model.generate(languageTask(text,ctx))
  return validateAI(raw,text,ctx)
}
export async function turn(s:Session,text:string,model?:BrowserProvider){
  if(!model || !needsModel(text,s))return step(s,{text})
  const ai=await interpretLocal(s,text,model)
  return ai?step(s,{text,ai,model:model.modelId}):step(s,{text,fallback:'Browser AI output did not pass validation. Rule-based simulation handled this message.'})
}
