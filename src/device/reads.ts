import { directory } from './archive.ts'

export type Query={kind:'metadata'} | {kind:'sample'|'project',slot:number}
type Reply={id:number,bytes:Uint8Array}
export type Reader=(request:Query,id:number,signal:AbortSignal)=>Promise<Reply>

function bounds(q:Query) {
  if(q?.kind==='metadata' && Object.keys(q).length===1) return 65536
  if((q?.kind==='project'||q?.kind==='sample') && Object.keys(q).length===2 &&
    Number.isInteger(q.slot) && q.slot>=1 && q.slot<=(q.kind==='sample'?999:9))
    return (q.kind==='sample'?64:4)*1048576
  throw Error('Invalid read request.')
}

// There is deliberately no Web MIDI or raw-message adapter here.
export class ReadSession {
  private read:Reader
  private id=0
  private active?:AbortController
  private closed=false
  constructor(reader:Reader) {this.read=reader}
  get isClosed(){return this.closed}
  close(){this.closed=true;this.active?.abort(Error('Session closed.'))}
  async request(q:Query,timeout=5000) {
    const limit=bounds(q)
    if(this.closed||this.active) throw Error('Read session closed or busy.')
    const controller=this.active=new AbortController(), id=++this.id
    const signal=controller.signal
    const timer=setTimeout(()=>controller.abort(Error('Read timed out.')),timeout)
    try {
      const response=await Promise.race([
        this.read(q,id,signal),
        new Promise<never>((_,reject)=>{
          if(signal.aborted) reject(signal.reason)
          else signal.addEventListener('abort',()=>reject(signal.reason),{once:true})
        }),
      ])
      if(response.id!==id || !(response.bytes instanceof Uint8Array) || response.bytes.length>limit)
        throw Error('Mismatched or oversized response.')
      return response.bytes
    } catch(error) {
      this.close()
      throw error
    } finally {clearTimeout(timer);this.active=undefined}
  }
}

export async function inspectBackup(file:Blob) {
  const archive=await directory(file)
  const projects=new Map<number,string>()
  const samples=new Map<number,{name:string,key:string,size:number}>()
  for(const [key,entry] of archive.entries) {
    const project=/^projects\/P0([1-9])\.tar$/i.exec(key)
    const sample=/^sounds\/(\d{3}) ([^/]+)\.wav$/i.exec(key)
    if(project) {
      const slot=Number(project[1])
      if(projects.has(slot)) throw Error('Duplicate project slot.')
      projects.set(slot,key)
    }
    if(sample) {
      const slot=Number(sample[1])
      if(!slot||samples.has(slot)) throw Error('Invalid or duplicate sound slot.')
      samples.set(slot,{key,name:sample[2],size:entry.size})
    }
  }
  if(!projects.size&&!samples.size) throw Error('No recognised EP backup content.')
  const session=new ReadSession(async(q,id,signal)=>{
    const key=q.kind==='metadata'?'meta.json':q.kind==='sample'?samples.get(q.slot)?.key:projects.get(q.slot)
    if(!key) throw Error('Slot absent from backup.')
    return {id,bytes:await archive.read(key,bounds(q),signal)}
  })
  const raw=await session.request({kind:'metadata'})
  const meta=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw))
  if(meta?.pak_version!==1 || !['user','factory','project'].includes(meta.pak_type) ||
    typeof meta.device_version!=='string'||!/^\d+\.\d+(\.\d+)?$/.test(meta.device_version))
    throw Error('Unknown backup format or missing firmware metadata.')
  const model=typeof meta.device_name==='string'?meta.device_name.slice(0,40):'unknown'
  if(/EP[ -]?\d+/i.test(model) && !/\bEP[ -]?133\b/i.test(model)) throw Error('This backup identifies a different EP model.')
  const generated=typeof meta.generated_at==='string' && /^[A-Za-z0-9 ,:+.\-]{4,40}$/.test(meta.generated_at)?meta.generated_at:undefined
  return {session,projects,samples,model,generated,version:String(meta.device_version),kind:String(meta.pak_type),
    sku:typeof meta.device_sku==='string'?meta.device_sku.slice(0,32):'unknown'}
}
