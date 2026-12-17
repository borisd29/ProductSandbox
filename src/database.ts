import { restoreWorkspace,validWorkspace,type Workspace } from './model.ts'
import {review} from './requirements.ts'
import {methods} from './scoring.ts'

export function checked(value:Workspace){
  if(!validWorkspace(value))throw Error('Invalid workspace. Check IDs, values and estimates.')
  for(const item of value.items){
    if(item.spec)review(item.spec)
    if(item.origin&&(!item.origin.baseline||!item.origin.columns||!item.origin.raw))throw Error('Missing import details.')
    if(item.info&&Object.values(item.info).some(v=>typeof v!=='string'))throw Error('Invalid item details.')
  }
  if(value.templates&&!value.templates.every(t=>Array.isArray(t.headers)&&Array.isArray(t.fields)&&t.settings?.values)||
    value.batches&&!value.batches.every(b=>Array.isArray(b.changes)&&(!b.projects||Array.isArray(b.projects)))||
    value.preferences&&(value.preferences.framework&&!methods.includes(value.preferences.framework)||
      typeof value.preferences.wsjfScale!=='string'||!value.preferences.models.some(m=>m.id===value.preferences?.model&&Array.isArray(m.criteria))))
    throw Error('Unsupported settings or history.')
  return value
}
export function fromBackup(raw:string){
  const payload=JSON.parse(raw)
  if(payload.version!==1||!payload.workspace)throw Error('Unknown backup version.')
  return checked(payload.workspace)
}
const db=new Promise<IDBDatabase>((resolve,reject)=>{
  const req=indexedDB.open('productsandbox.workspace',1)
  req.onupgradeneeded=()=>req.result.createObjectStore('projects')
  req.onsuccess=()=>resolve(req.result)
  req.onerror=()=>reject(req.error)
  req.onblocked=()=>reject(Error('Close other ProductSandbox tabs and reload.'))
})
// A reload can interrupt an ordinary edit before IndexedDB commits it.
// Only journal pending edits for this tab, never an uncommitted import.
const journal=(project:string)=>'productsandbox.pending.'+project
const pending=new Map<string,{version:number;time:number;workspace:Workspace}>()
window.addEventListener('pagehide',()=>{
  for(const [project,record] of pending){
    try{sessionStorage.setItem(journal(project),JSON.stringify(record))}catch{/* tab storage may be full */}
  }
})
export async function savedWorkspace(project:string):Promise<Workspace|undefined>{
  const store=(await db).transaction('projects').objectStore('projects')
  const record=await new Promise<any>((resolve,reject)=>{
    const req=store.get(project)
    req.onsuccess=()=>resolve(req.result)
    req.onerror=()=>reject(req.error)
  })
  let raw:string|null=null
  try{raw=sessionStorage.getItem(journal(project))}catch{/* optional */}
  if(raw){
    if(JSON.parse(raw).time>(record?.time??0)){
      const restored=fromBackup(raw)
      await persist(project,restored)
      return restored
    }
    try{sessionStorage.removeItem(journal(project))}catch{/* optional */}
  }
  if(record){
    if(record.version!==1)throw Error('Unknown project version.')
    return checked(record.workspace)
  }
  const old=project==='main'&&localStorage.getItem('productsandbox.scopeshift.v1')
  if(old){
    const legacy=restoreWorkspace(JSON.parse(old))
    if(!legacy)throw Error('Cannot read legacy workspace.')
    return checked(legacy)
  }
}
export async function persist(project:string,data:Workspace,edit=false){
  checked(data)
  const record={version:1,workspace:data,time:Date.now()}
  if(edit)pending.set(project,record)
  const connection=await db
  return new Promise<void>((resolve,reject)=>{
    const tx=connection.transaction('projects','readwrite')
    tx.oncomplete=()=>{
      const latest=pending.get(project)
      if(!latest||latest===record||(!edit&&latest.time<=record.time)){
        pending.delete(project)
        try{sessionStorage.removeItem(journal(project))}catch{/* optional */}
      }
      resolve()
    }
    tx.onabort=()=>reject(Error('Storage failed. Check free browser space and try again.'))
    tx.objectStore('projects').put(record,project)
  })
}
