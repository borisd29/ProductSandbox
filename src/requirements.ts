import { itemKey, type Item } from './model.ts'

export function searchFeatures(items: Item[], prefix: string, query: string) {
  const search = query.trim().toLowerCase()
  if (!search) return items
  const terms = search.split(/\s+/)
  const exact: Item[] = [], matches: Item[] = []
  for (const item of items) {
    const keys = [itemKey(item, prefix), item.info?.key ?? ''].map(key => key.toLowerCase())
    const text = keys.join(' ') + ' ' + item.title.toLowerCase()
    if (keys.includes(search)) exact.push(item)
    else if (terms.every(term => text.includes(term))) matches.push(item)
  }
  return exact.concat(matches)
}

export const categories = {
  happy: ['Happy path', 'Describe the successful result the user should see.'],
  missing: ['Missing information', 'List required fields and what happens if one is empty.'],
  invalid: ['Invalid input', 'Give a rejected example and the correction message.'],
  access: ['Unauthorized access', 'Specify which roles are denied and what they see.'],
  approval: ['Approval and rejection', 'Describe both decisions, who makes them and who gets notified.'],
  duplicate: ['Duplicate actions', 'Define what a second click or a repeated request should do.'],
  failure: ['External system failure', 'Specify a timeout and what happens if the service is unavailable.'],
  recovery: ['Error recovery', 'Explain how to retry without losing the user’s work.'],
  escalation: ['Human escalation', 'State when to involve a person and what context to pass on.'],
  accessibility: ['Accessibility considerations', 'Test keyboard navigation and screen reader feedback.'],
} as const
export type Category = keyof typeof categories
export const categoryIds = Object.keys(categories) as Category[]
export const storyFields = { role: 'As a', goal: 'I want', benefit: 'So that' }
export const steps = ['given', 'when', 'then'] as const
export type Criterion = Record<typeof steps[number], string> & { verified: boolean; id?:string; proposal?:string }
export type Assessment = { status: 'covered' | 'missing' } | { status: 'excluded'; reason?: string }
export type Requirements = {
  story: Record<keyof typeof storyFields, string>
  criteria: Criterion[]
  coverage: Partial<Record<Category, Assessment>>
}
export function blankRequirements(): Requirements {
  return { story: {role: '', goal: '', benefit: ''}, criteria: [], coverage: {} }
}
export function filled(c: Criterion) {
  return steps.every(step => c[step].trim().length > 0)
}
export function review(spec: Requirements = blankRequirements()) {
  const tips: { target: string; text: string }[] = []
  const { story, criteria, coverage } = spec
  if (!story.role.trim()) tips.push({ target: 'role', text: 'Name the person who needs this feature.' })
  if (!story.goal.trim()) tips.push({ target: 'goal', text: 'Describe the action the user wants to take.' })
  if (!story.benefit.trim()) tips.push({ target: 'benefit', text: 'Explain what the user gains from this action.' })
  if (!criteria.length) tips.push({ target: 'criteria', text: 'Add a Given / When / Then example for the main task.' })
  criteria.forEach((c, i) => {
    const gap = steps.find(step => !c[step].trim())
    if (gap || !c.verified) tips.push({target: 'criterion-' + i, text: gap
      ? 'Complete “' + gap + '” in criterion ' + (i + 1) + '.'
      : 'Check criterion ' + (i + 1) + ' against the expected result and mark it verified.'})
  })
  let covered = 0, excluded = 0, missing = 0
  for (const id of categoryIds) {
    const a = coverage[id]
    if (a?.status === 'covered') covered++
    else if (a?.status === 'excluded') excluded++
    else {
      if (a?.status === 'missing') missing++
      const [label, action] = categories[id]
      tips.push({target: id, text: label + ' — ' + action})
    }
  }
  const applicable = categoryIds.length - excluded
  const score = applicable ? Math.round(100 * covered / applicable) : null
  if (!applicable) tips.push({target: 'checklist', text: 'Review the exclusions with your team. No scenarios apply, so coverage cannot be scored.'})
  return { covered, applicable, excluded, missing, unassessed: applicable - covered - missing,
    score, tips, complete: tips.length === 0 }
}

export function needsReview(items: Item[], scope: number[]) {
  const selected=new Set(scope)
  return items.filter(item => selected.has(item.id) && !review(item.spec).complete)
}

const complete: Requirements = {
  story: {role: 'report analyst', goal: 'to export filtered rows as a CSV file', benefit: 'I can reconcile invoices offline'},
  criteria: [
    {given: 'I have export permission and five filtered rows', when: 'I choose Export CSV', then: 'The file contains the headers and exactly five rows.', verified: true},
    {given: 'My role cannot export', when: 'I request a download', then: 'Access is denied and no file is created.', verified: true},
    {given: 'The download fails', when: 'I activate Retry using the keyboard', then: 'Filters are preserved and a screen reader announces the result.', verified: true},
  ],
  coverage: {
    happy: {status:'covered'}, access: {status:'covered'}, recovery: {status:'covered'},
    accessibility: {status:'covered'}, duplicate: {status:'covered'}, invalid: {status:'covered'},
    missing: {status:'covered'}, approval: {status:'excluded', reason:'Export permission is granted by role. No approval workflow applies.'},
    failure: {status:'excluded', reason:'The browser creates the file from already loaded rows.'},
    escalation: {status:'excluded', reason:'Users can retry the local download themselves.'},
  },
}
const partial: Requirements = {
  story: {role:'team member', goal:'to sign in with my company account', benefit:''},
  criteria: [
    {given:'My company has enabled single sign-on', when:'I sign in with an active account', then:'I see my team dashboard.', verified:true},
    {given:'My account has been suspended', when:'I try to sign in', then:'I see an access denied message.', verified:false},
  ],
  coverage: {
    happy:{status:'covered'}, access:{status:'covered'}, invalid:{status:'covered'},
    missing:{status:'covered'}, duplicate:{status:'covered'}, accessibility:{status:'covered'},
    failure:{status:'missing'}, recovery:{status:'missing'},
    approval:{status:'excluded', reason:'The company provisions accounts before sign-in.'},
  },
}

export function portalRequirements(){
  const report=structuredClone(complete)
  report.story.benefit='I can review access requests offline'
  return {login:structuredClone(partial),report}
}

export function seedExamples(items: Item[]): Item[] {
  return items.map(item => {
    if (item.spec) return item
    if (item.id === 101 && item.title === 'Single sign-on for enterprise teams') return {...item, spec: partial}
    if (item.id === 103 && item.title === 'Export reports to CSV') return {...item, spec: complete}
    return item
  })
}
