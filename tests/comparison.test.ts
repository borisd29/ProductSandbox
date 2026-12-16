import test from 'node:test'
import assert from 'node:assert/strict'
import { measures, probeOne, probes } from '../src/agents/comparison.ts'
import { models } from '../src/agents/compat.ts'
import { prebuiltAppConfig } from '@mlc-ai/web-llm'
test('installed catalog matches selected model records without initialization',()=>{
  for(const model of models){
    const row=prebuiltAppConfig.model_list.find(m=>m.model_id===model.id)
    assert.equal(row?.vram_required_MB,model.vram)
    assert.deepEqual(row?.required_features??[],[])
  }
})
test('mocked invalid outputs never earn credit for simulation success',async()=>{
  for(const probe of probes){
    const row=await probeOne(probe,{generate:async()=>'invalid'})
    assert.equal(row.actual.pass,false)
    assert.equal(row.baseline.pass,true,probe.input)
    assert.equal(measures([row],'actual')['Fallback frequency'],'100% (1/1)')
    assert.equal(row.provider,'Rule-based fallback')
  }
})
test('mocked valid language output still passes through deterministic approval requirements',async()=>{
  const row=await probeOne(probes[1],{generate:async()=>'{"intent":"edit","quantity":"100"}'})
  assert.equal(row.actual.compliant,true)
  assert.equal(row.actual.actual,'Awaiting approval')
  assert.equal(row.actual.pass,true)
})
