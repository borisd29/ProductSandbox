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
export const defaults:Rules = {threshold:500,receipt:50,limit:1000,duration:90}
export const money = (amount:number) => '$'+amount.toLocaleString('en-US',{maximumFractionDigits:2})
export function matchOption(options:string[], input:string) {
  const lower = input.toLowerCase()
  return options.find(o=>new RegExp('(^|[^a-z])'+o.toLowerCase()+'s?([^a-z]|$)').test(lower))
}

