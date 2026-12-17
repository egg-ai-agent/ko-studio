import { loadRevision, type Revision } from '../samples/assets.ts'
import { render } from '../samples/edit.ts'
import { example } from '../samples/examples.ts'
import { readWave, type Sound } from '../samples/wave.ts'
import { voices, type Track, type Voice } from '../sequencer/pattern.ts'
import { route, type Instrument } from '../sequencer/instrument.ts'

function preview(voice:Voice):Sound {
  if (voice==='Tom'||voice==='Perc') {
    const rate=48000
    const data=new Float32Array(rate/4)
    for(let i=0;i<data.length;i++) {
      const t=i/rate
      data[i]=.5*Math.exp(-(voice==='Tom'?17:48)*t)*Math.sin(2*Math.PI*((voice==='Tom'?98:391)*t+1-Math.exp(-85*t)))
    }
    return {channels:[data],rate}
  }
  const sound=readWave(example(voice==='Kick'?'House kick':voice==='Clap'?'Handclap':'Open hat'))
  if (voice==='Closed hat') {
    const signal=sound.channels[0]
    for(let i=0;i<signal.length;i++) signal[i]*=Math.exp(-i/900)
  }
  return sound
}

function makeBuffer(sound:Sound) {
  const buffer=new AudioBuffer({length:sound.channels[0].length,numberOfChannels:sound.channels.length,sampleRate:sound.rate})
  const peaks=Array<number>(48).fill(0)
  sound.channels.forEach((channel,c)=>{
    buffer.getChannelData(c).set(channel)
    for(let i=0;i<channel.length;i++) {
      const bin=Math.floor(i*peaks.length/channel.length)
      peaks[bin]=Math.max(peaks[bin],Math.abs(channel[i]))
    }
  })
  return {buffer,peaks}
}

type AudioData=ReturnType<typeof makeBuffer>
const keyOf=(r:Revision)=>[r.revision,r.asset,r.edit.start,r.edit.end,r.edit.gain,r.edit.fadeIn,r.edit.fadeOut].join('/')

// Load on assignment or restore. No reads, decoding or PCM copies during a tick.
export class Bank {
  private cache=new Map<string,AudioData>()
  private inflight=new Map<string,Promise<void>>()
  private errors=new Map<string,string>()
  private needed=new Set<string>()
  private voices=new Map<Voice,AudioData>()
  changed=()=>{}
  sample(ref:Revision) {return this.cache.get(keyOf(ref))}
  issue(ref:Revision) {return this.errors.get(keyOf(ref))}
  get(t:Track) {
    return t.instrument.source==='sample' ? this.sample(t.instrument.clip!)?.buffer : this.voices.get(t.voice)?.buffer
  }
  sync(tracks:Track[],retry=false) {
    const refs=tracks.flatMap(t=>t.instrument.clip?[t.instrument.clip]:[])
    this.needed=new Set(refs.map(keyOf))
    for(const map of [this.cache,this.errors]) for(const key of map.keys()) if(!this.needed.has(key)) map.delete(key)
    for(const r of refs) {
      const key=keyOf(r)
      if (this.cache.has(key)||this.inflight.has(key)||!retry && this.errors.has(key)) continue
      this.errors.delete(key)
      this.inflight.set(key,this.load(r,key))
    }
  }
  private async load(r:Revision,key:string) {
    try {
      const {sound}=await loadRevision(r)
      if(!this.needed.has(key)) return
      const data=render(sound,r.edit)
      if(data.peak>1) throw Error('Clipped sound. Normalise '+r.name+' before assignment.')
      this.cache.set(key,makeBuffer(data))
    } catch(error) {
      if(this.needed.has(key)) this.errors.set(key,String(error))
    } finally {
      this.inflight.delete(key)
      this.changed()
    }
  }
  async prepare(tracks:Track[],output:boolean) {
    // Prewarm the six compact previews so voice swaps also work mid-loop.
    if(!this.voices.size && tracks.some(t=>route(t.instrument,output)==='preview')) {
      for(const voice of voices) this.voices.set(voice,makeBuffer(preview(voice)))
    }
    for(const t of tracks) {
      const source=route(t.instrument,output)
      if(source==='midi'&&!output) throw Error(t.name+' needs a MIDI output. Connect, mute it or change source.')
      if(source==='sample') {
        const ref=t.instrument.clip!
        await this.inflight.get(keyOf(ref))
        if(!this.sample(ref)) throw Error(this.issue(ref)??'Waiting for '+ref.name)
      }
    }
  }
}

export interface Lifetime {start:number,end:number,group:number}
export function victims<T extends Lifetime>(pool:T[],start:number,group:number,limit=32) {
  const live=pool.filter(v=>v.start<=start && v.end>start).sort((a,b)=>a.start-b.start)
  const cut=group ? live.filter(v=>v.group===group) : []
  if (live.length-cut.length>=limit) cut.push(live.find(v=>!cut.includes(v))!)
  return cut
}

// 24 bounded, reusable waveshapes. Zero dB bypasses the node entirely.
const curves=new Map<number,Float32Array<ArrayBuffer>>()
export function driveCurve(db:number) {
  if(!Number.isInteger(db)||db<1||db>24) throw Error('Invalid drive.')
  let curve=curves.get(db)
  if(!curve) {
    const gain=10**(db/20)-1
    curve=Float32Array.from({length:1025},(_,n)=>Math.tanh(gain*(n/512-1))/Math.tanh(gain))
    curves.set(db,curve)
  }
  return curve
}

interface Playing extends Lifetime {
  dispose:()=>void
  source:AudioBufferSourceNode
  cutoff:GainNode
  fadeAt?:number
  owner?:string
}

// The same node graph and voice policy run on AudioContext and OfflineAudioContext.
export class VoiceBus {
  private ctx:BaseAudioContext
  private pool=new Set<Playing>()
  readonly master:GainNode
  constructor(ctx:BaseAudioContext) {
    this.ctx=ctx
    this.master=ctx.createGain()
    this.master.gain.value=.45
    this.master.connect(ctx.destination)
  }
  private cut(v:Playing,at:number,fade=.003) {
    if(v.end<=at || (v.fadeAt!==undefined && v.fadeAt<=at)) return
    const end=Math.min(v.end,at+fade)
    // A ramp on the main envelope can start at its previous breakpoint,
    // attenuating the entire preceding beat. Anchor a separate fade at the cut.
    const param=v.cutoff.gain
    param.cancelScheduledValues(at)
    param.setValueAtTime(fade?1:0,at)
    if(fade) param.linearRampToValueAtTime(0,end)
    v.source.stop(end)
    v.end=end
    v.fadeAt=at
  }
  hit(buffer:AudioBuffer,i:Instrument,velocity:number,start:number,gate:number,owner?:string) {
    const ctx=this.ctx
    const rate=2**(i.tune/12)
    const length=Math.min(buffer.duration/rate,i.gated ? gate : Infinity)
    const end=start+length
    const attack=Math.min(i.attack/1000,length/2)
    const release=Math.min(i.release/1000,length-attack)
    const amp=10**(i.level/20)*velocity/127
    for(const v of victims([...this.pool],start,i.choke)) {
      this.cut(v,start,v.start===start ? 0 : .003)
      // A fading voice no longer occupies a slot for subsequent attacks.
      v.end=start
    }
    const source=ctx.createBufferSource()
    source.buffer=buffer
    source.playbackRate.value=rate
    const envelope=ctx.createGain()
    const param=envelope.gain
    param.setValueAtTime(attack?0:amp,start)
    if(attack) param.linearRampToValueAtTime(amp,start+attack)
    if(release) {
      param.setValueAtTime(amp,end-release)
      param.linearRampToValueAtTime(0,end)
    }
    const pan=ctx.createStereoPanner()
    pan.pan.value=i.pan/100
    const tone=i.tone
    const chain:AudioNode[]=[source]
    if(tone && !tone.bypass) {
      if(tone.filter!=='off') {
        const filter=ctx.createBiquadFilter()
        filter.type=tone.filter
        filter.frequency.value=Math.min(ctx.sampleRate*.49,tone.cutoff)
        filter.Q.value=tone.resonance
        chain.push(filter)
      }
      if(tone.drive) {
        const shaper=ctx.createWaveShaper()
        shaper.curve=driveCurve(tone.drive)
        shaper.oversample='2x'
        chain.push(shaper)
      }
    }
    const cutoff=ctx.createGain()
    chain.push(envelope,cutoff,pan)
    for(let n=0;n<chain.length;n++) chain[n].connect(chain[n+1]??this.master)
    const dispose=()=>{
      source.onended=null
      for(const node of chain) node.disconnect()
      this.pool.delete(voice)
    }
    const voice:Playing={start,end,group:i.choke,source,cutoff,owner:i.gated?owner:undefined,dispose}
    this.pool.add(voice)
    source.onended=dispose
    source.start(start)
    source.stop(end)
    // A live pad can arrive earlier than a sequencer hit in the lookahead.
    if(i.choke) {
      const next=[...this.pool].filter(v=>v.group===i.choke && v.start>start).sort((a,b)=>a.start-b.start)[0]
      if(next) this.cut(voice,next.start)
    }
  }
  release(owner:string) {
    for(const v of this.pool) if(v.owner===owner) this.cut(v,this.ctx.currentTime)
  }
  stop() {
    for(const v of this.pool) {v.source.stop();v.dispose()}
    this.pool.clear()
  }
}

export class Instruments {
  readonly bank=new Bank()
  private ctx?:AudioContext
  private bus?:VoiceBus
  meter?:AnalyserNode
  async ready(tracks:Track[],output:boolean) {
    const ctx=this.ctx ??= new AudioContext({latencyHint:'interactive'})
    if(!this.bus) {
      this.bus=new VoiceBus(ctx)
      this.meter=ctx.createAnalyser()
      this.meter.fftSize=2048
      this.bus.master.connect(this.meter)
    }
    await Promise.all([ctx.resume(),this.bank.prepare(tracks,output)])
  }
  // Convert once per transport step. Sampling two clocks separately for
  // each row can reorder simultaneous choke hits within one audio block.
  deadline(at:number) {
    return this.ctx ? this.ctx.currentTime+Math.max(0,at-performance.now())/1000 : undefined
  }
  hit(t:Track,velocity:number,start:number|undefined,gate:number,owner?:string) {
    const buffer=this.bank.get(t)
    if(!buffer||!this.ctx||!this.bus) return false
    this.bus.hit(buffer,t.instrument,velocity,start??this.ctx.currentTime,gate/1000,owner)
    return true
  }
  release(owner:string) {this.bus?.release(owner)}
  stop() {this.bus?.stop()}
  close() {
    this.stop()
    void this.ctx?.close()
    this.ctx=this.bus=this.meter=undefined
  }
}
