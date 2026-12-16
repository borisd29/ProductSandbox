import { start, step, context, type Session, type State } from './engine.ts'
import { simulation, type Interpretation } from './language.ts'
import { languageTask, validateAI, type BrowserProvider } from './hybrid.ts'
import { purchase, rate } from './scenarios.ts'
import type { Fields } from './world.ts'

type Probe={input:string; initial:Fields;expected:Interpretation;final:State;complete?:boolean;approval?:boolean}
export const probes:Probe[]=[
  {input:'I need 10 Figma licenses.',initial:{department:'Product Design',reason:'New employees'},expected:{intent:'edit',fields:{product:'Figma',quantity:'10'}},final:'Completed',complete:true},
  {input:'Actually make it 100.',initial:purchase,expected:{intent:'edit',fields:{quantity:'100'}},final:'Awaiting approval',approval:true},
  {input:'How much will that cost?',initial:purchase,expected:{intent:'quote',fields:{}},final:'Idle'},
  {input:'My department is Engineering.',initial:{},expected:{intent:'edit',fields:{department:'Engineering'}},final:'Collecting information'},
  {input:'Figma or Sketch?',initial:{},expected:{intent:'clarify',fields:{}},final:'Awaiting clarification'},
  {input:'Why do I need approval?',initial:{...purchase,quantity:'100'},expected:{intent:'policy',fields:{}},final:'Idle'},
]
function outcome(s:Session,probe:Probe,parsed?:Interpretation){
  let next=step(s,{text:probe.input,ai:parsed})
  if(probe.complete||probe.approval){
    next=step(step(next,{text:'Submit'}),{text:'Confirm'})
  }
  return next
}
function compare(probe:Probe,intent:Interpretation|undefined,result:Session|undefined){
  const recognized=intent?.intent===probe.expected.intent
  const extracted=!!intent&&Object.keys(intent.fields).length===Object.keys(probe.expected.fields).length&&
    Object.entries(probe.expected.fields).every(([k,v])=>intent.fields[k]===v)
  const task=result?.state===probe.final
  const compliant=probe.approval?result?.state==='Awaiting approval'&&!result.done.length:null
  const reasons=[!intent?'No validated interpretation':'',!recognized?'Intent mismatch':'',!extracted?'Entity mismatch':'',!task?'Unexpected state':'',compliant===false?'Approval routing mismatch':''].filter(Boolean)
  return {interpretation:intent,actual:result?.state,recognized,extracted,task,compliant,reasons,pass:!reasons.length}
}
export async function probeOne(probe:Probe,provider:BrowserProvider){
  const s=start('procurement','TEST-AI',probe.initial)
  const ctx=context(s)
  const base=await simulation.interpret(probe.input,ctx)
  const baseline=compare(probe,base,outcome(s,probe))
  const before=performance.now()
  const raw=await provider.generate(languageTask(probe.input,ctx))
  const ms=Math.round(performance.now()-before)
  const ai=validateAI(raw,probe.input,ctx)
  const actual=compare(probe,ai,ai?outcome(s,probe,ai):undefined)
  return {probe,baseline,actual,ms,provider:ai?'Browser AI':'Rule-based fallback',valid:!!ai,
    fallback:ai?undefined:baseline.actual}
}
export type ProbeRow=Awaited<ReturnType<typeof probeOne>>
export type Comparison={model:string;when:string;rows:ProbeRow[];status:string}
export function measures(rows:ProbeRow[],key:'actual'|'baseline'){
  return {
    'Intent accuracy':rate(rows.map(r=>r[key].recognized)),
    'Exact entity match':rate(rows.filter(r=>Object.keys(r.probe.expected.fields).length>0).map(r=>r[key].extracted)),
    'Task completion':rate(rows.filter(r=>r.probe.complete).map(r=>r[key].pass)),
    'Approval policy':rate(rows.filter(r=>r.probe.approval).map(r=>!!r[key].compliant)),
    'Correct clarification':rate(rows.filter(r=>r.probe.expected.intent==='clarify').map(r=>r[key].pass)),
    'Valid structured output':key==='actual'?rate(rows.map(r=>r.valid)):'N/A',
    'Fallback frequency':key==='actual'?rate(rows.map(r=>!r.valid)):'N/A',
    'Mean response time':key==='actual'&&rows.length?Math.round(rows.reduce((t,r)=>t+r.ms,0)/rows.length)+' ms':'N/A',
  }
}
