import Papa from 'papaparse'
import { unzipSync,zipSync,strFromU8,strToU8 } from 'fflate'
import { XMLParser,XMLValidator } from 'fast-xml-parser'

export type Grid=string[][]
export type Book={sheets:{name:string;rows:Grid}[];delimiter:string;encoding:string}
function limit(rows:Grid){
  if(rows.length>5001||rows.some(r=>r.length>150||r.some(c=>c.length>50000))||rows.reduce((n,r)=>n+r.length,0)>200000)
    throw Error('Limit exceeded. Use up to 5,001 rows, 150 columns, 200,000 cells and 50,000 characters per cell.')
  return rows
}
export function csv(text:string,delimiter=''){
  const result=Papa.parse<string[]>(text.replace(/^\uFEFF/,''),{delimiter,delimitersToGuess:[',',';','\t'],preview:5003})
  const error=result.errors.find(e=>e.type!=='Delimiter')
  if(error)throw Error(error.message+' near row '+((error.row??0)+1))
  const rows=result.data
  if(rows.at(-1)?.length===1&&!rows.at(-1)?.[0])rows.pop()
  return {sheets:[{name:'Text',rows:limit(rows)}],delimiter:result.meta.delimiter,encoding:'UTF-8'}
}
export function read(bytes:Uint8Array,xlsx:boolean,delimiter='',encoding=''):Book{
  if(bytes.length>5*1024*1024)throw Error('Choose a file up to 5 MB.')
  if(xlsx)return workbook(bytes)
  if(!encoding){
    try{new TextDecoder('utf-8',{fatal:true}).decode(bytes);encoding='utf-8'}
    catch{encoding='windows-1252'}
  }
  const text=new TextDecoder(encoding).decode(bytes)
  if(text.includes('\0'))throw Error('Unsupported binary file. Use CSV or XLSX.')
  return {...csv(text,delimiter),encoding}
}
function workbook(bytes:Uint8Array):Book{
  let size=0,count=0,cells=0
  const files=unzipSync(bytes,{filter:f=>{
    if(++count>1000||(size+=f.originalSize)>24*1024*1024)throw Error('Workbook expands beyond the safety limit. Export a smaller CSV.')
    return /^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|styles\.xml|worksheets\/[^/]+\.xml)$/.test(f.name)
  }})
  const parser=new XMLParser({ignoreAttributes:false,attributeNamePrefix:'@',parseTagValue:false,trimValues:false,removeNSPrefix:true,processEntities:false})
  function xml(path:string){
    const body=files[path]&&strFromU8(files[path])
    if(!body||/<!DOCTYPE|<!ENTITY/i.test(body)||XMLValidator.validate(body)!==true)throw Error('Unsupported or damaged workbook. Try a CSV export.')
    return parser.parse(body)
  }
  const list=(a:any):any[]=>a==null?[]:Array.isArray(a)?a:[a]
  const text=(x:any):string=>String(x?.['#text']??(typeof x==='object'?'':x??'')).replace(/&(amp|quot|apos|lt|gt|#x[\da-f]+|#\d+);/gi,(_,s:string)=>
    ({amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"} as Record<string,string>)[s]??String.fromCodePoint(s.startsWith('#x')?parseInt(s.slice(2),16):+s.slice(1)))
  const rich=(x:any)=>x?.r?list(x.r).map(r=>text(r.t)).join(''):text(x?.t)
  const book=xml('xl/workbook.xml').workbook
  const rels=list(xml('xl/_rels/workbook.xml.rels').Relationships.Relationship)
  const shared=files['xl/sharedStrings.xml']?list(xml('xl/sharedStrings.xml').sst.si).map(rich):[]
  const styles=files['xl/styles.xml']?xml('xl/styles.xml').styleSheet:{}
  const dates=list(styles.cellXfs?.xf).map(x=>{
    const id=+x['@numFmtId']
    return id>=14&&id<=22||id>=45&&id<=47||list(styles.numFmts?.numFmt).some(f=>+f['@numFmtId']===id&&/[dy]/i.test(f['@formatCode']))
  })
  const epoch=['1','true'].includes(book.workbookPr?.['@date1904'])?24107:25569
  const sheets=list(book.sheets.sheet).map(sh=>{
    const rel=rels.find(r=>r['@Id']===sh['@id']&&r['@TargetMode']!=='External')
    if(!rel)throw Error('Cannot read worksheet reference.')
    const path=rel['@Target'].replace(/^\/?xl\//,'')
    const rows:Grid=[]
    for(const r of list(xml('xl/'+path).worksheet.sheetData?.row)){
      const n=Number(r['@r']??rows.length+1)
      if(!Number.isInteger(n)||n<1||n>5001)throw Error('Too many worksheet rows. Remove unused formatted rows.')
      while(rows.length<n)rows.push([])
      const line=rows[n-1]
      for(const c of list(r.c)){
        const letters=c['@r']?.match(/^[A-Z]+/)?.[0]
        const col=letters?[...letters].reduce((v,k)=>v*26+k.charCodeAt(0)-64,0)-1:line.length
        if(col>=150||++cells>200000)throw Error('Too many worksheet cells or columns.')
        while(line.length<=col)line.push('')
        const v=text(c.v), t=c['@t']
        if(t==='e')throw Error('Excel error at '+c['@r']+'. Correct the cell before import.')
        line[col]=t==='s'?(v?shared[+v]??'':''):t==='inlineStr'?rich(c.is):
          v&&(!t||t==='n')&&dates[+c['@s']]?new Date(Math.round((+v-epoch)*86400000)).toISOString().replace('T00:00:00.000Z',''):v
      }
    }
    return {name:text(sh['@name']),rows:limit(rows)}
  })
  if(!sheets.length)throw Error('No readable worksheets.')
  return {sheets,encoding:'XLSX',delimiter:''}
}
export const safeCSV=(rows:Grid)=>'\uFEFF'+Papa.unparse(rows,{escapeFormulae:/^(?:\s*[=+\-@＝＋－＠]|[\t\r\n])/})
const escapeXML=(s:string)=>s.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
export function excel(rows:Grid){
  const ns='http://schemas.openxmlformats.org/'
  const main=ns+'spreadsheetml/2006/main', office=ns+'officeDocument/2006/relationships'
  const rel=(type:string,target:string)=>strToU8('<Relationships xmlns="'+ns+'package/2006/relationships"><Relationship Id="rId1" Type="'+office+'/'+type+'" Target="'+target+'"/></Relationships>')
  const col=(n:number):string=>(n>26?col(Math.floor((n-1)/26)):'')+String.fromCharCode(65+(n-1)%26)
  const body=rows.map((r,i)=>'<row r="'+(i+1)+'">'+r.map((v,j)=>'<c r="'+col(j+1)+(i+1)+'" t="inlineStr"><is><t xml:space="preserve">'+escapeXML(String(v))+'</t></is></c>').join('')+'</row>').join('')
  return zipSync({
    '[Content_Types].xml':strToU8('<Types xmlns="'+ns+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'),
    '_rels/.rels':rel('officeDocument','xl/workbook.xml'),
    'xl/workbook.xml':strToU8('<workbook xmlns="'+main+'" xmlns:r="'+office+'"><sheets><sheet name="Backlog" sheetId="1" r:id="rId1"/></sheets></workbook>'),
    'xl/_rels/workbook.xml.rels':rel('worksheet','worksheets/sheet1.xml'),
    'xl/worksheets/sheet1.xml':strToU8('<worksheet xmlns="'+main+'"><sheetData>'+body+'</sheetData></worksheet>')
  })
}
export function download(name:string,data:unknown){
  const part=name.endsWith('.csv')?safeCSV(data as Grid):name.endsWith('.xlsx')?excel(data as Grid).buffer as ArrayBuffer:JSON.stringify(data,null,2)
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([part]))
  a.download=name;a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
