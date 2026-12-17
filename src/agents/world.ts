export const departments = [
  {name:'Product Design', center:'PD-20', budget:5000, manager:'Nora Chen', task:'Design studio induction'},
  {name:'Engineering', center:'EN-40', budget:12000, manager:'Luis Park', task:'Developer environment setup'},
  {name:'Operations', center:'OP-60', budget:1800, manager:'Ari Lane', task:'Operations safety briefing'},
]
export const catalog = [
  {name:'Figma', price:30, vendor:'Cloudline', type:'Software'},
  {name:'Sketch', price:18, vendor:'Cloudline', type:'Software'},
  {name:'Canvas', price:12, vendor:'Beta Supply', type:'Software'},
  {name:'Laptop', price:1200, vendor:'North Hardware', type:'Equipment'},
  {name:'Monitor', price:260, vendor:'North Hardware', type:'Equipment'},
]
export const approved = ['Cloudline','North Hardware']
export const roles = ['Employee','Manager','Finance reviewer','Human support operator'] as const
export type Role = typeof roles[number]
export const operator = roles[3]
export const company = 'Aster Vale'
export const requester = 'Mia Reed'
export const delegate = 'Sam Bell'
export const finance = 'Jo Hart'
export const records = [
  {id:'PO-118', title:'2 Monitor units for Operations', state:'Open'},
  {id:'IT-086', title:'Console access for Mia Reed', state:'Completed'},
  {id:'CS-008', title:'Delayed export', state:'Investigating'},
]
export const conditions = ['Missing required information','Insufficient permissions','Budget exceeded',
  'Manager unavailable','Delegated approver available','External service unavailable','Duplicate request',
  'Conflicting policies','Ambiguous user intent','Approval rejected','Partial execution failure',
  'Request timeout','Unapproved vendor','Invalid request quantity','Missing receipt','Changed business policy'] as const
export type Condition = typeof conditions[number]
export type Fields = Record<string,string>
export type Template = {
  name:string; description:string; objective:string; fields:Record<string,string>
  options:Record<string,string[]>; sample:string; actions:string[]; policy:string; failures:Condition[]
}
const department = departments.map(d=>d.name)
export const agents:Record<string,Template> = {
  onboarding:{
    name:'HR Onboarding',description:'Prepare an employee’s first day.',objective:'Check documentation and coordinate equipment and induction.',
    fields:{hire:'New employee',department:'Department',equipment:'Equipment',documents:'Documentation'},
    options:{hire:['Robin Moss','Tao Diaz','Ivy Hale'],department,equipment:['Laptop','Monitor'],documents:['Complete','Missing']},
    sample:'Onboard Robin Moss in Engineering with a Laptop',
    actions:['Register hire','Assign equipment','Schedule induction'],
    policy:'Complete documentation and manager approval are required before equipment assignment.',failures:[]
  },
  access:{
    name:'IT Access',description:'Request time-limited application access.',objective:'Grant the least privilege for a justified period.',
    fields:{system:'System',access:'Access role',duration:'Duration in days',reason:'Business justification'},
    options:{system:['Console','Analytics','Workspace'],access:['Viewer','Editor','Administrator']},
    sample:'Request Analytics Viewer for 30 days',
    actions:['Register access request','Grant temporary role'],
    policy:'Manager approval required. Administrator access requires a separate security review.',failures:[]
  },
  expense:{
    name:'Expense Management',description:'Submit a synthetic reimbursement.',objective:'Reimburse eligible expenses with the right evidence.',
    fields:{category:'Expense category',amount:'Amount in USD',receipt:'Receipt'},
    options:{category:['Travel','Meals','Training','Personal'],receipt:['Attached','Missing']},
    sample:'Submit a Travel expense for $240',
    actions:['Record expense','Schedule reimbursement'],
    policy:'Only business expenses qualify. Finance reviews claims above the receipt threshold.',failures:['Missing receipt']
  },
  support:{
    name:'Customer Support',description:'Register a case and confirm the resolution.',objective:'Classify the impact and refer outages to an operator.',
    fields:{issue:'Issue type',description:'Issue description',resolution:'Resolution confirmation'},
    options:{issue:['Outage','Billing','Login'],resolution:['Resolved','Unresolved']},
    sample:'Open a Billing case',
    actions:['Register case','Confirm resolution','Close case'],
    policy:'Outages and unresolved issues require human assistance. Close only after resolution is confirmed.',failures:[]
  },
  procurement:{
    name:'Procurement', description:'Order software licenses or equipment.', objective:'Purchase approved products within budget.',
    fields:{product:'Product',quantity:'Quantity',department:'Department',reason:'Business justification'},
    options:{product:catalog.map(p=>p.name),department}, sample:'I need 10 Figma licenses for my team.',
    actions:['Reserve funds','Create purchase order'], policy:'Approved vendors only. Orders above the threshold need a manager.',
    failures:['Budget exceeded','Unapproved vendor','Invalid request quantity']
  },
}
export const commonFailures = conditions.filter(f=>!['Budget exceeded','Unapproved vendor','Invalid request quantity','Missing receipt'].includes(f))
export function choices(agent:string) { return [...commonFailures,...agents[agent].failures] }
export type Rules = {threshold:number; receipt:number; limit:number; duration:number}
export const ruleLabels:Record<keyof Rules,string> = {
  threshold:'Purchase approval above ($)', receipt:'Receipt required above ($)',
  limit:'Expense limit ($)', duration:'Maximum access days',
}
export const defaults:Rules = {threshold:500,receipt:50,limit:1000,duration:90}
export const money = (amount:number) => '$'+amount.toLocaleString('en-US',{maximumFractionDigits:2})
export function matchOption(options:string[], input:string) {
  const lower = input.toLowerCase()
  return options.find(o=>new RegExp('(^|[^a-z])'+o.toLowerCase()+'s?([^a-z]|$)').test(lower))
}
