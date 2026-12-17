import { demo, itemKey, type Workspace, type Scenario } from './model.ts'
import { seedExamples } from './requirements.ts'
import { priorityDemo } from './samples.ts'

function originals(project: string) {
  return project === 'demo' ? priorityDemo() : structuredClone(demo)
}

// Older backups predate sample markers. Only recognize original IDs with their
// original titles. Imported records are protected even when linked to a sample.
export function prepareWorkspace(project: string, saved?: Workspace): Workspace {
  const source = originals(project)
  const data = saved ?? source
  const items = data.items.map(item => {
    const sampleId = data.samplesTagged ? item.sampleId :
      source.items.find(s => s.id === item.id && s.title === item.title)?.id
    const result = sampleId && !item.origin ? {...item, sampleId} : item
    if (sampleId && !item.origin && !item.spec && project === 'main') {
      const example = seedExamples([item])[0].spec
      if (example) result.spec = structuredClone(example)
    }
    const spec = result.spec
    if (!spec || spec.criteria.every(c => c.id)) return result
    const criteria = spec.criteria.map((c,index) => ({...c, id: c.id ?? item.id + '-' + index}))
    return {...result, spec: {...spec, criteria}}
  })
  const scenarios = data.scenarios.map((plan): Scenario => {
    if (data.samplesTagged) return plan
    const original = source.scenarios.find(s => s.name === plan.name)
    return original && original.unit === plan.unit && original.pointCapacity === plan.pointCapacity &&
      original.hourCapacity === plan.hourCapacity && plan.scope.some(id => items.some(i => i.sampleId && i.id === id))
      ? {...plan, sample: 'demo'} : plan
  })
  return {...data, items, scenarios, samplesTagged: true}
}

export function demoChanges(data: Workspace, project: string, reset: boolean) {
  const removed = data.items.filter(i => i.sampleId && !i.origin)
  const ids = new Set(removed.map(i => i.id))
  const items = data.items.filter(i => !ids.has(i.id))
  const scenarios: Scenario[] = []
  let active = 0, nextId = data.nextId
  const removedPlans: string[] = []
  for (const [index, plan] of data.scenarios.entries()) {
    const scope = plan.scope.filter(id => !ids.has(id))
    if (plan.sample && !scope.length) {
      if (plan.sample === 'demo') removedPlans.push(plan.name)
      continue
    }
    if (index === data.active) active = scenarios.length
    scenarios.push({...plan, scope, sample: undefined})
  }
  if (reset) {
    const source = prepareWorkspace(project)
    const used = new Set(items.map(i => i.id))
    const keys = new Set(items.map(i => itemKey(i, data.prefix).toUpperCase()))
    const previous = new Map(removed.map(i => [i.sampleId,i.id]))
    const restored = new Map<number, number>()
    for (const sample of source.items) {
      let id = previous.get(sample.id) ?? sample.id
      const customKey = sample.customKey && !keys.has(sample.customKey) ? sample.customKey : undefined
      while (used.has(id) || keys.has(itemKey({id,customKey}, data.prefix))) id = nextId++
      nextId = Math.max(nextId, id + 1)
      const item = {...sample, id, customKey}
      restored.set(sample.id, id)
      items.push(item)
      used.add(id)
      keys.add(itemKey(item, data.prefix))
    }
    const names = new Set(scenarios.map(s => s.name.toLowerCase()))
    for (const plan of source.scenarios) {
      let name = names.has(plan.name.toLowerCase()) ? plan.name + ' (demo)' : plan.name
      let suffix = 2
      while (names.has(name.toLowerCase())) name = plan.name + ' (demo ' + suffix++ + ')'
      scenarios.push({...plan, name, scope: plan.scope.map(id => restored.get(id)!)})
      names.add(name.toLowerCase())
    }
  }
  if (!scenarios.length) scenarios.push({name:'My release', scope:[], unit:'points', pointCapacity:40, hourCapacity:160, sample:'empty'})
  const workspace = {...data, items, scenarios, active, nextId}
  return {workspace, removed, removedPlans}
}
