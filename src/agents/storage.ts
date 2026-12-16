export function readLocal<T>(key:string, fallback:T, valid:(value:T)=>boolean) {
  try {
    const raw=localStorage.getItem('productsandbox.agents.'+key)
    if(raw===null) return {value:fallback,blocked:false}
    const record=JSON.parse(raw)
    if(record.version===1 && valid(record.data)) return {value:record.data as T,blocked:false}
  } catch { /* Leave unreadable records untouched. */ }
  return {value:fallback,blocked:true}
}

export function writeLocal(key:string,data:unknown) {
  try {
    localStorage.setItem('productsandbox.agents.'+key,JSON.stringify({version:1,data}))
    return true
  } catch {return false}
}

export function download(name:string,data:unknown) {
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
  const link=document.createElement('a')
  link.download=name+'.json'
  link.href=url
  link.click()
  setTimeout(()=>URL.revokeObjectURL(url),2000)
}

