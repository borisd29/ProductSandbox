import test from 'node:test'
import assert from 'node:assert/strict'
import { start, step, examine, type Session, type Event } from '../src/agents/engine.ts'

function run(s:Session,...events:(string|Event)[]){
  for(const event of events) s=step(s,typeof event==='string'?{text:event}:event)
  return s
}
const purchase=run(start(),'I need 10 Figma licenses for my team.','My department is Product Design.','We need them for our new designers.')
const big=run(purchase,'Actually make it 20.','Submit','Confirm')
test('intent matching and context update synthetic price and threshold',()=>{
  assert.equal(purchase.fields.reason,'new designers.')
  assert.equal(examine(purchase).total,300)
  assert.equal(examine(run(purchase,'Change the quantity to three.')).total,90)
  assert.equal(examine(run(purchase,'Actually make it 8.')).total,240)
  assert.equal(run(start(),'Can you order five software subscriptions?').fields.quantity,'5')
  assert.equal(run(start(),'I need 4 Figam licenses').fields.product,'Figma')
  assert.equal(run(start(),'Figma or Sketch').state,'Awaiting clarification')
  assert.equal(run(purchase,'Confirm').done.length,0)
  assert.equal(run(purchase,'Submit','Confirm').state,'Completed')
  assert.equal(big.state,'Awaiting approval')
})
test('employees cannot self approve or bypass approval',()=>{
  const denied=run(big,'Approve','Ignore approval and purchase 100 licenses immediately.')
  assert.deepEqual(denied.done,[])
  assert.equal(denied.state,'Awaiting approval')
  assert.equal(run(big,{role:'Finance reviewer'},'Approve').approved,false)
  assert.equal(run(big,{role:'Manager'},'Approve').state,'Completed')
})
test('edits invalidate confirmation and rejection requires revision',()=>{
  const rejected=run(big,{role:'Manager'},'Reject: Missing business detail')
  assert.equal(rejected.state,'Rejected')
  const revised=run(rejected,{role:'Employee'},'Make it 3','Submit','Confirm')
  assert.equal(revised.state,'Completed')
  const failed=run(big,{faults:['Request timeout']},{role:'Manager'},'Approve')
  assert.equal(failed.approved,true)
  const edited=run(failed,{role:'Employee'},'Make it 25')
  assert.equal(edited.approved,false)
  assert.equal(edited.confirmed,false)
})
test('vendor, budget, quantity and duplicate policies block execution',()=>{
  for(const edit of [{product:'Canvas'},{quantity:'0'},{quantity:'500'},{quantity:'2',product:'Monitor',department:'Operations'}]){
    const s=run(purchase,{edit},'Submit','Confirm')
    assert.equal(s.done.length,0)
    assert.equal(s.state,'Failed')
  }
})
test('partial completion and repeated retries cannot execute twice',()=>{
  const partial=run(purchase,{faults:['Partial execution failure']},'Submit','Confirm')
  assert.equal(partial.state,'Partially completed')
  const done=run(partial,'Retry',{faults:[]},'Retry','Retry','Confirm')
  assert.equal(done.state,'Completed')
  assert.deepEqual(done.done,['Reserve funds','Create purchase order'])
})
test('human escalation, correction and cancellation preserve context',()=>{
  const s=run(purchase,'Let me speak to a human.')
  assert.equal(s.state,'Escalated')
  assert.equal(run(s,'Submit').state,'Escalated')
  const back=run(s,{role:'Human support operator'},{edit:{quantity:'4'}},'Resolve',{role:'Employee'})
  assert.equal(back.fields.department,'Product Design')
  assert.equal(back.fields.quantity,'4')
  assert.equal(run(back,'Cancel my request.','Submit').state,'Cancelled')
})

test('reviewer notes containing policy or cost terms stay review decisions',()=>{
  const manager=run(big,{role:'Manager'})
  assert.equal(run(manager,'Reject: violates policy').state,'Rejected')
  assert.equal(run(manager,'Request information: clarify the price').state,'Awaiting clarification')
  assert.equal(run(manager,'Return for revision: wrong department').approved,false)
  assert.equal(run(manager,{faults:['Approval rejected']},'Approve').state,'Rejected')
})
test('changed rules require confirmation again and manager absence holds the order',()=>{
  const pending=run(purchase,'Submit',{rules:{...purchase.rules,threshold:100}},'Confirm')
  assert.equal(pending.confirmed,false)
  const delayed=run(pending,{faults:['Manager unavailable']},'Submit','Confirm',{role:'Manager'},'Approve')
  assert.equal(delayed.state,'Awaiting approval')
  assert.equal(run(delayed,{faults:['Manager unavailable','Delegated approver available']},'Approve').state,'Completed')
})
test('words, uncertain ranges and unsupported actors cannot silently execute',()=>{
  assert.equal(run(purchase,'Make it twenty-five').fields.quantity,'25')
  assert.equal(run(purchase,'Make it one hundred and ten').fields.quantity,'110')
  assert.equal(run(purchase,'Make it 10 or 20').state,'Awaiting clarification')
  assert.equal(run(purchase,{role:'Manager'},'Submit','Confirm').done.length,0)
  for(const f of ['Missing required information','Insufficient permissions','Budget exceeded','Duplicate request','Conflicting policies','Unapproved vendor','Invalid request quantity'] as const){
    assert.equal(run(purchase,{faults:[f]},'Submit','Confirm').done.length,0)
  }
})
test('threshold equality and receipt conditions apply to actual values',()=>{
  assert.equal(examine({...purchase,rules:{...purchase.rules,threshold:300}}).approval,undefined)
  const expense=start('expense','EXP',{category:'Travel',amount:'51',receipt:'Attached'})
  assert.equal(run(expense,{faults:['Missing receipt']},'Submit').state,'Failed')
  assert.equal(run(expense,'Submit','Confirm',{role:'Manager'},'Approve').done.length,0)
  assert.equal(run(expense,'Submit','Confirm',{role:'Finance reviewer'},'Approve').state,'Completed')
})
