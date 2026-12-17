// Lab-only bridge. The responder is a generated fixture, never a MIDI port.
import { checkIdentity, firmwareInquiry, identityInquiry, readFirmware } from '../src/device/identity.ts'
import { fileInquiry, fileReply, type Inquiry } from '../src/device/file-wire.ts'
import { readInventory } from '../src/device/inventory.ts'

type Request = Inquiry | {kind:'identity'|'firmware'}
type Responder = (bytes:number[])=>Promise<number[]|null>
export type Trace = {request:Request, id:number, size:number, replySize?:number, accepted:boolean}

export class Replay {
  private loss=new AbortController()
  readonly trace:Trace[]=[]
  pending?:Trace
  closed=false
  disconnect(){ this.loss.abort(Error('Simulated USB disconnect.')) }

  async run(reply:Responder, cancel:AbortSignal, progress=(message:string)=>{void message}) {
    if(this.closed||this.trace.length) throw Error('Replay already used.')
    const signal=AbortSignal.any([cancel,this.loss.signal])
    let id=4093
    const exchange=async(request:Request,packet:number[])=>{
      signal.throwIfAborted()
      if(this.pending) throw Error('Overlapping request.')
      const row:Trace={request,id:request.kind==='identity'?0:id,size:packet.length,accepted:false}
      this.pending=row
      this.trace.push(row)
      const deferred=Promise.withResolvers<number[]>()
      const stop=()=>deferred.reject(signal.reason)
      const timer=setTimeout(()=>deferred.reject(Error('Simulated timeout.')),(request.kind==='identity'||request.kind==='firmware')?1800:3500)
      signal.addEventListener('abort',stop,{once:true})
      try {
        void reply(packet).then(bytes=>{if(bytes) deferred.resolve(bytes)},deferred.reject)
        const bytes=await deferred.promise
        signal.throwIfAborted()
        row.replySize=bytes.length
        if(bytes.length>1024 || bytes.some(b=>!Number.isInteger(b)||b<0||b>255)) throw Error('Invalid reply size or bytes.')
        return Uint8Array.from(bytes)
      } finally {
        clearTimeout(timer)
        signal.removeEventListener('abort',stop)
        this.pending=undefined
      }
    }
    try {
      checkIdentity(await exchange({kind:'identity'},[...identityInquiry]))
      this.trace.at(-1)!.accepted=true
      const firmware=readFirmware(await exchange({kind:'firmware'},firmwareInquiry(id)),id)
      this.trace.at(-1)!.accepted=true
      return await readInventory(firmware,async q=>{
        if(this.trace.length>=32770) throw Error('Message limit.')
        id=id%4095+1
        const data=fileReply(await exchange(q,fileInquiry(id,q)),id)
        this.trace.at(-1)!.accepted=true // frame accepted, record validation follows
        return data
      },progress)
    } finally { this.closed=true }
  }
}
