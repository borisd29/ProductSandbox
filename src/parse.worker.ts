import { read } from './files'
self.onmessage=({data})=>{
  try{self.postMessage({book:read(new Uint8Array(data.bytes),data.xlsx,data.delimiter,data.encoding)})}
  catch(e){self.postMessage({error:String(e)})}
}
