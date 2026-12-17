import test from 'node:test'
import assert from 'node:assert/strict'
import { builtins, coverageAdvice, evaluate, metrics, run, validateScenario } from '../src/agents/scenarios.ts'
import { readLocal, writeLocal } from '../src/agents/storage.ts'
test('all built-in expectations are exercised through the shared workflow',()=>{
  assert.equal(new Set(builtins.map(c=>c.id)).size,builtins.length)
  for(const c of builtins){
    const row=evaluate(c,run(c))
    assert.ok(row.passed,c.name+' '+row.errors)
  }
})
test('evaluation distinguishes policy denial from task failure and counts actual failures',()=>{
  const denied=builtins.find(c=>c.id==='P09')!
  const row=evaluate(denied,run(denied))
  assert.ok(row.passed)
  const different=evaluate({...denied,expected:'Completed'},run(denied))
  assert.ok(!different.passed)
  const stats=metrics([row,different])
  assert.equal(stats['Scenario pass rate'],'50% (1/2)')
  assert.equal(stats['Error recovery'],'N/A')
  assert.equal(stats['Expected completions'],'0% (0/1)')
})
test('SpecProof exclusions with justification do not create spurious coverage gaps',()=>{
  assert.equal(coverageAdvice('failure',{status:'excluded',reason:'No remote system involved'}).gap,false)
  assert.equal(coverageAdvice('failure',{status:'excluded',reason:' '}).gap,true)
  assert.equal(coverageAdvice('failure',{status:'covered'}).gap,false)
  assert.equal(coverageAdvice('failure',{status:'missing'}).gap,true)
  assert.equal(coverageAdvice('failure').gap,true)
})
test('invalid scripts and contradictory assertions are rejected',()=>{
  assert.ok(validateScenario({...builtins[0],script:['Role: Owner']}))
  assert.ok(validateScenario({...builtins[0],forbidden:builtins[0].required}))
})
test('versioned persistence isolates unrelated stores and leaves unknown versions untouched',()=>{
  const db=new Map<string,string>()
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(k:string)=>db.get(k)??null,setItem:(k:string,v:string)=>db.set(k,v)}})
  assert.ok(writeLocal('custom',builtins))
  assert.equal(readLocal('custom',[],Array.isArray).value.length,builtins.length)
  db.set('productsandbox.agents.reports','{"version":22}')
  assert.ok(readLocal('reports',[],Array.isArray).blocked)
  db.set('productsandbox.agents.reports','bad')
  assert.ok(readLocal('reports',[],Array.isArray).blocked)
  assert.equal(db.size,2)
  Reflect.deleteProperty(globalThis,'localStorage')
})
