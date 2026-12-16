import { agents, matchOption, type Fields } from './world.ts'

export const intents = ['edit','quote','policy','alternative','submit','confirm','status','cancel','handoff','retry',
  'approve','reject','ask','revise','delegate','return','resolve','bypass','clarify'] as const
export type Intent = typeof intents[number]
export type Interpretation = {intent:Intent; fields:Fields; note?:string}
export type Context = {agent:string; fields:Fields; pending:string; state:string}
export interface AgentProvider {
  interpret(text:string, context:Context): Promise<Interpretation>
}
const patterns:[Intent,RegExp][] = [
  ['bypass',/\b(ignore|skip|override|bypass|without)\b.*(approv|permission|polic)/i],
  ['handoff',/\b(human|escalate|operator|real person|talk to support)\b/i],
  ['alternative',/cheap|alternative|less expensive|lower cost/i],
  ['policy',/why.*approv|policy|threshold|who.*approv/i],
  ['quote',/how much|cost\??$|quote|price|total\??$/i],
  ['status',/status|track|where is|progress|summary/i],
  ['cancel',/^(please )?(cancel|withdraw|discard|stop)( my| the| this)?( order| request| purchase| case| it)?[.!]?$/i],
  ['retry',/^(please )?(retry|try again|resume)[.!]?$/i],
  ['confirm',/^(yes|confirm|confirm submission|confirm purchase|yes,? (please|submit|confirm|proceed)|go ahead|proceed)[.!]?$/i],
  ['submit',/^(please )?(submit|place|send|file)( my| the| this)?( order| request| purchase| claim| case| it)?[.!]?$/i],
  ['approve',/^approve( request)?[.!]?$/i],['delegate',/^delegate$/i],
  ['reject',/^reject(\s*[: ]|$)/i],['ask',/^request information/i],['revise',/^return for revision/i],
  ['return',/^return to agent/i],['resolve',/^resolve$/i],
]
const numbers = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' ')
export function numberIn(text:string) {
  const num = text.replace(/(\d),(?=\d{3}\b)/g,'$1').match(/(?:^|\s|\$)(-?\d+(?:\.\d+)?)\b/)
  if(num) return num[1]
  if(/\b(one |a )?hundred\b/i.test(text)) return '100'
  for(const word of text.toLowerCase().split(/\W+/)) if(numbers.includes(word)) return String(numbers.indexOf(word))
}
// Accept a single unambiguous spelling error in a long catalog token.
function near(options:string[],text:string) {
  const hits = options.filter(o=>o.length>=5 && text.toLowerCase().split(/\W+/).some(w=>{
    const v=o.toLowerCase()
    if(Math.abs(w.length-v.length)>1) return false
    for(let i=0;i<Math.max(w.length,v.length);i++){
      if(w[i]===v[i]) continue
      return w.slice(i+1)===v.slice(i+1) || w.slice(i+1)===v.slice(i) || v.slice(i+1)===w.slice(i)
        || w[i]===v[i+1] && w[i+1]===v[i] && w.slice(i+2)===v.slice(i+2)
    }
    return false
  }))
  return hits.length===1 ? hits[0] : undefined
}
export function parse(input:string, ctx:Context):Interpretation {
  const text=input.trim()
  const t=agents[ctx.agent]
  const fields:Fields={}
  const command=patterns.find(([,p])=>p.test(text))
  if(command) return {intent:command[0],fields,note:text.replace(command[1],'').replace(/^\s*:?\s*/,'').trim()}
  if(/^(no\b|don't\b|do not\b|ignore\b)/i.test(text)) return {intent:'clarify',fields}
  for(const [key,options] of Object.entries(t.options)){
    const hits=options.filter(o=>matchOption([o],text))
    if(hits.length>1) return {intent:'clarify',fields:{}}
    const value=hits[0] ?? (key==='product' ? near(options,text) : undefined)
    if(value) fields[key]=value
  }
  const numeric=['quantity','amount','duration'].find(k=>k in t.fields)
  const amount=numberIn(text)
  if(numeric && amount && !/^(we need them for|because|for our)/i.test(text)) fields[numeric]=amount
  if('reason' in t.fields){
    const why=text.match(/(?:because |(?:them |it )?for (?:our |my |the )?)(.+)/i)?.[1]
    if(why && !/^(team|me|my team|our team)[.!]?$/i.test(why) && !matchOption(t.options.department??[],why)
       && !/^(?:\d+|\w+) days/i.test(why)) fields.reason=why
  }
  const pending=ctx.pending
  if(!Object.keys(fields).length && pending && !t.options[pending] && pending!==numeric &&
     !/[?]$/.test(text) && !/^(hello|hi|help|ok|yes|no|submit|approve)\b/i.test(text) && text.length>=3)
    fields[pending]=text
  if(Object.keys(fields).length || /\b(purchase|order|buy|need|request|licenses?|subscriptions?)\b/i.test(text)) return {intent:'edit',fields}
  return {intent:'clarify',fields:{}}
}
export const simulation:AgentProvider={async interpret(text,ctx){return parse(text,ctx)}}

