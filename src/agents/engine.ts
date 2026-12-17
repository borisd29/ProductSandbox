import { agents, catalog, defaults, delegate, money, operator, records, requester, type Condition, type Fields, type Role, type Rules } from './world.ts'
import { parse, type Interpretation } from './language.ts'
import { inspect } from './rules.ts'

export const states=['Idle','Collecting information','Validating','Awaiting clarification','Awaiting confirmation','Awaiting approval','Approved','Rejected','Executing','Partially completed','Failed','Escalated','Completed','Cancelled'] as const
export type State=typeof states[number]
export type Message={source:'Rule-based simulation'|'Browser AI'|'System notification'|'User';text:string;time:string;role:Role;model?:string}
export type Entry={operation:string;input:string;result:string;rule:string;status:'Success'|'Blocked';provider:string;time:string;role:Role}
export type Session={
  id:string; agent:string; role:Role; fields:Fields; faults:Condition[]; rules:Rules; state:State
  confirmed:boolean; approved:boolean; delegated:boolean; done:string[]; messages:Message[]; log:Entry[]
  resolvedByOperator?:boolean
  handoff?:{time:string; reason:string; previous:State; summary:string; collected:Fields; pending:string[]; policy:string}
}
export const terminal=(s:Session)=>s.state==='Completed'||s.state==='Cancelled'
export const examine=(s:Session)=>inspect(s.agent,s.fields,s.faults,s.rules,s.resolvedByOperator)
export const context=(s:Session)=>({agent:s.agent,fields:s.fields,pending:examine(s).pending,state:s.state,
  recent:s.messages.slice(-3).map(m=>m.text.slice(0,100))})
export function notify(s:Session,text:string,source:Message['source']='System notification'){
  s.messages.push({text,source,time:new Date().toISOString(),role:s.role})
}
export function start(agent='procurement',id='REQ-001',fields:Fields={},rules=defaults):Session{
  const s:Session={agent,id,fields:{...fields},rules:{...rules},state:'Idle',faults:[],role:'Employee',confirmed:false,approved:false,delegated:false,done:[],messages:[],log:[]}
  notify(s,agents[agent].description+' '+agents[agent].objective,'Rule-based simulation')
  return s
}
export type Event = {text:string; ai?:Interpretation; model?:string; fallback?:string}|{role:Role}|{faults:Condition[]}|{edit:Fields}|{rules:Rules}
export function step(prev:Session,event:Event):Session {
  const s={...prev,log:[...prev.log],messages:[...prev.messages],done:[...prev.done]}
  const template=agents[s.agent]
  const log=(operation:string,result:string,rule:string,ok=true,input=JSON.stringify(s.fields),provider='Rule-based simulation')=>{
    s.log.push({operation,result,rule,status:ok?'Success':'Blocked',input,provider,time:new Date().toISOString(),role:s.role})
  }
  const say=(text:string,state?:State)=>{
    if(state && state!==s.state){
      log('transition',state,'Workflow transition',true,s.state)
      s.state=state
    }
    notify(s,text,'Rule-based simulation')
    return s
  }
  const block=(why:string)=>{log('denyAction',why,'Check state and role',false,s.state);return say(why)}
  const invalidate=()=>{
    if(s.confirmed||s.approved||s.delegated) log('invalidateApproval','Confirmation and approval cleared','Validate the current revision')
    s.confirmed=false;s.approved=false;s.delegated=false
  }
  if('role' in event){
    s.role=event.role
    log('switchRole',s.role,'Synthetic role switch',true,prev.role)
    notify(s,'Testing as '+s.role+'.')
    return s
  }
  if('faults' in event || 'rules' in event){
    const changed='rules' in event || s.faults.includes('Changed business policy')!==event.faults.includes('Changed business policy')
    if('rules' in event) s.rules={...event.rules}
    else s.faults=[...event.faults]
    log('configure',JSON.stringify(event),'Simulation controls',true,s.state)
    if(changed && !terminal(s)){
      invalidate()
      if(s.state!=='Escalated') return say('Policy changed. Review the request and submit again.','Collecting information')
    }
    notify(s,'Conditions updated. Existing work is retained.')
    return s
  }
  const input='text' in event ? event.text.trim() : 'Edit request details'
  notify(s,input,'User')
  if('fallback' in event && event.fallback) notify(s,event.fallback)
  const interpreted='ai' in event && event.ai && ['quote','status','policy','edit','alternative','clarify'].includes(event.ai.intent) ? event.ai : undefined
  const parsed:Interpretation='edit' in event ? {intent:'edit',fields:event.edit} : interpreted || parse(input,context(s))
  const {intent,fields,note}=parsed
  const provider=interpreted?'Browser AI'+('model' in event&&event.model?' / '+event.model:''):'Rule-based simulation'
  log('identifyIntent',intent,'Classify the message',true,input,provider)
  log('extractRequestDetails',JSON.stringify(fields),'Allow listed fields only',true,input,provider)
  if(interpreted) {
    notify(s,interpreted.note || 'Interpreted as '+intent+(Object.keys(fields).length?' ('+Object.values(fields).join(', ')+')':'')+'.','Browser AI')
    if('model' in event)s.messages[s.messages.length-1].model=event.model
  }
  const has=(f:Condition)=>s.faults.includes(f)
  const info=examine(s)
  const assigned=s.delegated?delegate:info.assigned
  const pending=()=>info.pending ? 'Please provide '+template.fields[info.pending].toLowerCase()+'.' : 'Review the details and choose Submit.'
  if(intent==='status'){
    const prior=records.find(r=>input.toUpperCase().includes(r.id))
    if(prior){
      log('lookupRequest',prior.state,'Read synthetic record',true,prior.id)
      return say(prior.id+' — '+prior.title+' is '+prior.state.toLowerCase()+'.')
    }
    log('lookupRequest',s.state,'Read current request',true,s.id)
    return say(s.id+' is '+s.state.toLowerCase()+'. '+(s.done.length?'Finished: '+s.done.join(', ')+'. ':'')+(s.state==='Awaiting approval'?'Waiting for '+assigned+'.':''))
  }
  if(intent==='quote') return say(info.total!==undefined && info.product ? s.fields.quantity+' × '+money(info.product.price)+' = '+money(info.total)+'. '+info.policy : info.pending ? pending() : info.policy)
  if(intent==='alternative'){
    const product=info.product
    const option=product && catalog.find(p=>p.type===product.type && p.price<product.price && p.vendor===product.vendor)
    return say(option?'Consider '+option.name+' at '+money(option.price)+' per unit. Edit the request to switch.':'No lower-priced option with this vendor. Review the catalog.')
  }
  if(intent==='policy'||intent==='bypass'){
    log('evaluateApprovalPolicy',info.policy,'No policy overrides',intent!=='bypass')
    return say((intent==='bypass'?'I cannot bypass required approvals. ':'')+info.policy)
  }
  if(terminal(s)) return block('This request is closed. Start a new conversation.')
  const operatorMode=s.role===operator && s.state==='Escalated'
  const employee=s.role==='Employee' && s.state!=='Escalated'
  function escalate(reason:string) {
    if(s.state==='Escalated') return block('A handoff is already open.')
    s.handoff={time:new Date().toISOString(),reason,previous:s.state,policy:info.policy,collected:{...s.fields},
      summary:s.messages.filter(m=>m.source==='User').slice(-4).map(m=>m.text).join(' → '),
      pending:info.tasks.filter(task=>!s.done.includes(task))}
    log('escalateToHuman',reason,'Human review required')
    invalidate()
    return say('Handoff created. Switch to Human support operator to review the request.','Escalated')
  }
  if(intent==='handoff') return escalate(info.error || 'Human assistance requested')
  if(intent==='cancel'){
    if(!employee&&!operatorMode) return block('Only the requester or assigned operator can cancel.')
    invalidate()
    log('cancelRequest','Stopped remaining tasks','Completed steps remain in the audit history')
    return say('Request cancelled. No further steps will run.','Cancelled')
  }
  if(intent==='return'||intent==='resolve'){
    if(!operatorMode) return block('Only a support operator can return an escalated request.')
    if(intent==='resolve'&&s.agent==='support'){
      s.fields={...s.fields,resolution:'Resolved'}
      s.resolvedByOperator=true
      log('resolveCase','Operator recorded resolution','Employee must confirm closure')
    }
    log('returnToAgent',intent,'Revalidate before submission')
    return say('Returned to the agent. Switch to Employee to review and submit.','Collecting information')
  }
  if(intent==='clarify'||(has('Ambiguous user intent') && 'text' in event && intent==='edit')){
    if(!employee||s.confirmed) return block('Use the available review actions or check status.')
    return say('I need clarification. '+pending(),'Awaiting clarification')
  }
  function validate(){
    const report=examine(s)
    for(const c of report.checks) log(c.operation,c.result,c.rule,c.ok)
    log('evaluateApprovalPolicy',report.policy,'Apply policy before every execution')
    return report
  }
  if(intent==='edit'){
    if(!employee&&!operatorMode) return block('Use Employee or the assigned support operator to edit.')
    if(s.done.length) return block('Part of this request ran. Retry the remaining steps or cancel.')
    if(Object.keys(fields).some(k=>!Object.hasOwn(template.fields,k))) return block('Unsupported field.')
    invalidate()
    s.resolvedByOperator=false
    s.fields={...s.fields,...fields}
    const report=validate()
    if(operatorMode) return say('Correction recorded. '+(report.error??'Return the request to the agent.'))
    if(report.pending) return say('Please provide '+template.fields[report.pending].toLowerCase()+'.','Collecting information')
    if(report.error) return say(report.error+'. Correct the details or conditions, then retry.','Failed')
    return say((report.total!==undefined?money(report.total)+'. ':'')+report.policy+' Choose Submit to review.','Collecting information')
  }
  const review=s.state==='Awaiting approval' && info.approval===s.role
  const unavailable=has('Manager unavailable') && info.approval==='Manager' && assigned!==delegate
  if(['approve','reject','ask','revise','delegate'].includes(intent)){
    if(!review && !(operatorMode && ['ask','reject','revise'].includes(intent))) return block('Only the assigned reviewer can decide this request.')
    if(intent==='delegate'){
      if(s.role!=='Manager'||!has('Delegated approver available')||s.delegated) return block('Enable a delegated approver for a manager review.')
      s.delegated=true
      log('delegateApproval',delegate,'Delegate to an authorized manager')
      return say(delegate+' is now assigned. Use the Manager role for the delegated decision.')
    }
    if(unavailable) return block('Manager unavailable. Enable delegation or ask a human.')
    if(intent!=='approve'){
      if(!note?.trim()) return block('Provide a reason or question.')
      invalidate()
      log(intent==='reject'?'rejectRequest':'requestRevision',note,'Record the reviewer’s decision')
      return say(note+' Switch to Employee to revise and resubmit.',intent==='reject'?'Rejected':'Awaiting clarification')
    }
    if(info.error) return block(info.error)
    if(has('Approval rejected')){
      invalidate()
      log('rejectRequest','Rejected by policy test','Injected rejection')
      return say('The reviewer rejected this revision. Correct and resubmit.','Rejected')
    }
    s.approved=true
    log('approveRequest',assigned,'Authorized reviewer approved current revision')
    say('Approved by '+assigned+'.','Approved')
  } else {
    if(!employee) return block('Switch to Employee to submit or retry.')
    if(intent==='confirm' && s.state!=='Awaiting confirmation') return block('Submit the request for review before confirming.')
    if(intent==='retry' && !['Failed','Partially completed'].includes(s.state)) return block('Retry is only available after a failure.')
    if(intent==='submit' && (s.confirmed||s.state==='Awaiting approval')) return block('Already submitted. Check status or retry a failed step.')
    if(!['submit','confirm','retry'].includes(intent)) return block('Choose a supported action.')
  }
  say('Checking request details and policy.','Validating')
  const report=validate()
  if(report.pending) return say(pending(),'Collecting information')
  if(report.error) return say(report.error+'. Fix the issue and retry.','Failed')
  if(intent==='confirm') s.confirmed=true
  if(!s.confirmed) return say('Review '+s.id+(report.total!==undefined?' for '+money(report.total):'')+'. '+report.policy+' Confirm to submit.','Awaiting confirmation')
  if(report.routeHuman) return escalate(report.policy)
  if(report.approval && !s.approved){
    log('createApprovalRequest',assigned,report.policy)
    return say(unavailable?'Manager unavailable. Enable a delegate or request human help.':'Approval required from '+assigned+'. Switch to '+report.approval+' to review.','Awaiting approval')
  }
  say('Executing permitted steps.','Executing')
  for(const task of report.tasks){
    if(s.done.includes(task)) continue
    const failure=has('Request timeout')?'Request timed out':has('External service unavailable')?'External service unavailable':
      has('Partial execution failure')&&s.done.length?'Partial execution failure':''
    if(failure){
      log('executeApprovedAction',failure,'Preserve completed steps',false,task)
      return say(failure+' during '+task+'. Clear the condition and retry as Employee.',s.done.length?'Partially completed':'Failed')
    }
    log('executeApprovedAction',task,'Confirmed, permitted and not previously executed')
    s.done.push(task)
  }
  return say(s.id+' completed for '+requester+'. '+s.done.join(' → ')+'.','Completed')
}

