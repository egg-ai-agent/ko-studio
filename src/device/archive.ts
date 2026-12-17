// Local, user-selected ZIP files only. No extraction to disk or URL requests.
const MiB=1048576
const decoder=new TextDecoder('utf-8',{fatal:true})
type Entry={name:string,size:number,compressed:number,method:number,offset:number,crc:number}
const crcTable=Uint32Array.from({length:256},(_,index)=>{
  let value=index
  for(let i=0;i<8;i++) value=(value>>>1)^((value&1)?0xedb88320:0)
  return value
})
export function crc32(bytes:Uint8Array) {
  let crc=-1
  for(const b of bytes) crc=(crc>>>8)^crcTable[(crc^b)&255]
  return (crc^-1)>>>0
}

function path(name:string) {
  const normal=name.replace(/^\//,'').replace(/^\.\//,'')
  if(!normal || normal.startsWith('/') || normal.includes('\\') || normal.includes('\0') ||
    normal.split('/').some(part=>part==='..'||part==='.')) throw Error('Invalid archive name.')
  return normal
}
export async function directory(blob:Blob) {
  if(blob.size<22 || blob.size>192*MiB) throw Error('Choose a .pak or .ppak up to 192 MiB.')
  const tail=new DataView(await blob.slice(-65557).arrayBuffer())
  let end=tail.byteLength-22
  while(end>=0 && (tail.getUint32(end,true)!==0x06054b50 ||
    end+22+tail.getUint16(end+20,true)!==tail.byteLength)) end--
  if(end<0 || tail.getUint32(end+4,true)!==0) throw Error('Expected a single-volume ZIP backup.')
  const count=tail.getUint16(end+10,true)
  const length=tail.getUint32(end+12,true), start=tail.getUint32(end+16,true)
  if(!count||count>2048||length>2*MiB||start+length!==blob.size-tail.byteLength+end||
     count!==tail.getUint16(end+8,true)) throw Error('Unexpected archive directory.')
  const view=new DataView(await blob.slice(start,start+length).arrayBuffer())
  const entries=new Map<string,Entry>()
  let at=0, total=0
  for(let n=0;n<count;n++) {
    if(at+46>length||view.getUint32(at,true)!==0x02014b50) throw Error('Bad ZIP directory header.')
    const flags=view.getUint16(at+8,true), method=view.getUint16(at+10,true)
    const crc=view.getUint32(at+16,true), compressed=view.getUint32(at+20,true)
    const size=view.getUint32(at+24,true), nameLen=view.getUint16(at+28,true)
    const offset=view.getUint32(at+42,true)
    total+=size
    if(flags&1 || ![0,8].includes(method) || nameLen>512 || at+46+nameLen>length ||
       size>64*MiB||total>256*MiB || offset+30+compressed>start) throw Error('Unsupported or oversized ZIP entry.')
    const name=path(decoder.decode(new Uint8Array(view.buffer,at+46,nameLen)))
    if(entries.has(name)) throw Error('Ambiguous duplicate archive name.')
    entries.set(name,{name,size,compressed,method,offset,crc})
    at+=46+nameLen+view.getUint16(at+30,true)+view.getUint16(at+32,true)
  }
  if(at!==length) throw Error('Invalid ZIP directory length.')
  async function read(key:string,limit:number,signal:AbortSignal) {
    const e=entries.get(key)
    if(!e || e.size>limit || e.compressed>limit+65536) throw Error('Missing or oversized backup member.')
    const header=new DataView(await blob.slice(e.offset,e.offset+30).arrayBuffer())
    const n=header.getUint16(26,true), begin=e.offset+30+n+header.getUint16(28,true)
    if(header.getUint32(0,true)!==0x04034b50 || header.getUint16(6,true)&1 ||
       header.getUint16(8,true)!==e.method || n>512 || begin+e.compressed>start ||
       path(decoder.decode(await blob.slice(e.offset+30,e.offset+30+n).arrayBuffer()))!==key)
      throw Error('ZIP member mismatch.')
    const packed=blob.slice(begin,begin+e.compressed).stream()
    const stream=e.method===8 ? packed.pipeThrough(new DecompressionStream('deflate-raw'),{signal}) : packed
    const reader=stream.getReader()
    const bytes=new Uint8Array(e.size)
    let cursor=0
    try {
      while(true) {
        signal.throwIfAborted()
        const result=await reader.read()
        if(result.done) break
        if(cursor+result.value.length>e.size) throw Error('Oversized inflated data.')
        bytes.set(result.value,cursor)
        cursor+=result.value.length
      }
    } finally {void reader.cancel().catch(()=>{})}
    if(cursor!==e.size || crc32(bytes)!==e.crc) throw Error('Backup checksum mismatch.')
    return bytes
  }
  return {entries,read}
}

export interface Member {offset:number,bytes:Uint8Array}
export function members(tar:Uint8Array) {
  const files=new Map<string,Member>()
  if(tar.length>4*MiB||!tar.length||tar.length%512) throw Error('Invalid project block size.')
  let directories=0, terminated=false
  for(let at=0;at<tar.length;) {
    const block=tar.subarray(at,at+512)
    if(block.every(v=>v===0)) {
      terminated=tar.length-at>=1024
      if(tar.subarray(at).some(v=>v!==0)) throw Error('Unexpected trailing project data.')
      break
    }
    const text=(n:number,len:number)=>decoder.decode(block.subarray(n,n+len)).split('\0')[0]
    const octal=(n:number,len:number)=>{
      const digits=text(n,len).trim()
      if(!/^[0-7]*$/.test(digits)) throw Error('Invalid TAR number.')
      return parseInt(digits||'0',8)
    }
    const sum=block.reduce((s,v,i)=>s+(i>=148 && i<156?32:v),0)
    if(sum!==octal(148,8)) throw Error('Project header checksum failed.')
    const size=octal(124,12), kind=block[156]
    const raw=text(0,100)
    at+=512
    if(![0,48,53].includes(kind) || at+size>tar.length || files.size+directories>=750 ||
        (kind===53 && size)) throw Error('Unsupported project member.')
    const name=path(raw)
    if(kind===53) directories++
    else {
      if(files.has(name)) throw Error('Duplicate project member.')
      files.set(name,{offset:at,bytes:tar.subarray(at,at+size)})
    }
    at+=Math.ceil(size/512)*512
  }
  // Factory P06–P09 have valid, checksummed directory headers but no files.
  if(!files.size && (!directories || !terminated)) throw Error('No project members.')
  return files
}
