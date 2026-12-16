import { agents, approved, catalog, departments, delegate, finance, money, type Condition, type Fields, type Rules, type Role } from './world.ts'

export type Check = {operation:string; result:string; rule:string; ok:boolean}
export function inspect(agent:string, fields:Fields, faults:Condition[], rules:Rules) {
  const template=agents[agent]
  const has=(f:Condition)=>faults.includes(f)
  const checks:Check[]=[]
  const check=(operation:string,ok:boolean,result:string,rule:string)=>checks.push({operation,result,ok,rule})
  const pending=Object.keys(template.fields).find(k=>!fields[k]?.trim()) ?? ''
  const dept=departments.find(d=>d.name===fields.department)
  const product=catalog.find(p=>p.name===fields.product)
  const quantity=Number(fields.quantity)
  const total=product && Number.isSafeInteger(quantity) && quantity>0 ? product.price*quantity : undefined
  const budget=has('Budget exceeded') ? 0 : dept?.budget
  const threshold=has('Changed business policy') ? 0 : rules.threshold
  let approval:Role|undefined
  let policy=template.policy
  let tasks=template.actions
  let routeHuman=false
  const invalid=Object.entries(template.options).find(([key,list])=>fields[key] && !list.includes(fields[key]))
  check('validateRequest',!pending && !invalid && !has('Missing required information'),
    invalid ? 'Unknown '+template.fields[invalid[0]] : pending ? 'Missing '+template.fields[pending] : has('Missing required information') ? 'Required data unavailable' : 'Fields present','Collect required catalog values')
  check('checkPermissions',!has('Insufficient permissions'),has('Insufficient permissions')?'Requester is not permitted':'Requester permitted','Employee submission rights')
  check('checkPolicy',!has('Conflicting policies'),has('Conflicting policies')?'Policies conflict. Ask a human to review.':'No conflict','Block contradictory policies')
  if(agent==='procurement'){
    check('validateQuantity',Number.isSafeInteger(quantity)&&quantity>0&&quantity<=1000&&!has('Invalid request quantity'),
      'Quantity must be a whole number from 1 to 1,000','Purchase limits')
    if(product){
      check('checkVendor',approved.includes(product.vendor)&&!has('Unapproved vendor'), product.vendor+' must be on the approved list','Approved vendors only')
      if(total!==undefined){
        check('calculateCost',true,quantity+' × '+money(product.price)+' = '+money(total),'Synthetic unit price')
        if(budget!==undefined) check('checkBudget',total<=budget,money(total)+' requested against '+money(budget)+' available','Department budget')
      }
    }
    policy='Manager approval above '+money(threshold)+'. '+(total===undefined?'Choose a product and quantity.':money(total)+(total>threshold?' exceeds ':' is within ')+money(threshold)+'.')
    if(total!==undefined && total>threshold) approval='Manager'
  }
  if(has('Changed business policy') && !approval) { approval='Manager'; policy='Updated policy requires a manager.' }
  const duplicate=has('Duplicate request') || (agent==='procurement' && fields.product==='Monitor' && quantity===2 && dept?.name==='Operations')
  check('checkDuplicateRequest',!duplicate,duplicate?'Duplicate request. Review existing records before proceeding.':'No duplicate','One operation per request')
  const assigned=approval==='Finance reviewer'?finance:has('Manager unavailable')&&has('Delegated approver available')?delegate:dept?.manager ?? 'Nora Chen'
  const error=checks.find(c=>!c.ok)?.result
  return {checks, pending, total, budget, dept, product, approval, assigned, policy, tasks, error, routeHuman}
}

