import type { Report } from './scenarios.ts'

// Keep large logs outside the small localStorage quota shared with the product workspace.
function openArchive():Promise<IDBDatabase>{
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open('productsandbox.agent-evaluations',1)
    request.onupgradeneeded=()=>request.result.createObjectStore('reports',{keyPath:'id'})
    request.onerror=()=>reject(request.error)
    request.onblocked=()=>reject(Error('Archive unavailable'))
    request.onsuccess=()=>resolve(request.result)
  })
}
export async function archive(report:Report){
  const db=await openArchive()
  try {
    await new Promise<void>((resolve,reject)=>{
      const tx=db.transaction('reports','readwrite')
      tx.oncomplete=()=>resolve()
      tx.onabort=()=>reject(tx.error)
      tx.objectStore('reports').add(report)
    })
  }finally{db.close()}
}
export async function readArchive(){
  const db=await openArchive()
  try {
    const reports=await new Promise<Report[]>((resolve,reject)=>{
      const request=db.transaction('reports').objectStore('reports').getAll()
      request.onsuccess=()=>resolve(request.result)
      request.onerror=()=>reject(request.error)
    })
    return reports.sort((a,b)=>b.when.localeCompare(a.when))
  }finally{db.close()}
}
