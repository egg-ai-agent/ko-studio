import { MidiSession } from '../midi/session.ts'
import { byNote } from '../midi/profile.ts'
import { Instruments } from '../audio/instruments.ts'
import { audible } from '../audio/bounce.ts'
import { route, seeded } from './instrument.ts'
import { Preview } from '../audio/preview.ts'
import { Workspace } from './library.ts'
import { activeTracks, lengthOf, localGate, record, type Track } from './pattern.ts'
import { Transport, subdivisions, stepsPerBar, type Sync } from './timing.ts'

function counters() {
  return { submitted:0, busy:0, overdubs:0, stack:0, preview:0 }
}

export interface PadAttack {
  note:number
  channel:number
  velocity:number
  track?:Track
  local:'disabled'|'unassigned'|'external'|'triggered'|'missing'
}

export class Studio {
  private auditionStops=new Set<()=>void>()
  onAuditionStop=(fn:()=>void)=>{
    this.auditionStops.add(fn)
    return ()=>{this.auditionStops.delete(fn)}
  }
  private attacks=new Set<(hit:PadAttack)=>void>()
  onPadAttack=(fn:(hit:PadAttack)=>void)=>{
    this.attacks.add(fn)
    return ()=>{this.attacks.delete(fn)}
  }
  stats = counters()
  readonly midi: MidiSession
  readonly workspace = new Workspace()
  readonly transport: Transport
  readonly local = new Instruments()
  private pads = new Map<string,number>()
  private preview = new Preview()
  private serial = 0
  private auditionId = 0
  private recorded = new Map<number, number>()
  private timers = new Set<ReturnType<typeof setTimeout>>()
  private state = {
    sync: 'notes' as Sync, controller:false, assets:0, pressed:new Set<number>(), running:false, armed:false, click:false, message:'',
  }
  private listeners = new Set<() => void>()
  subscribe = (fn: () => void) => {
    this.listeners.add(fn)
    return () => { this.listeners.delete(fn) }
  }
  snapshot = () => this.state
  private set(change: Partial<typeof this.state>) {
    this.state = {...this.state,...change}
    this.listeners.forEach(fn => fn())
  }

  constructor(midi: MidiSession) {
    this.midi = midi
    const work = this.workspace
    this.local.bank.changed=()=>this.set({assets:this.state.assets+1})
    this.transport = new Transport({
      readyAt: () => midi.readyAt,
      flush: (now,limit) => {
        if (!midi.flush(now, limit)) this.transport.stop('Output unavailable. Check your MIDI route.')
      },
      pulse: at => {
        if (!midi.clock(at)) this.transport.stop('Clock output lost.')
      },
      step: ({ at,index,duration,straight }) => {
        const { pattern, prefs } = work.doc
        const step = index % lengthOf(pattern)
        const audioStart=this.local.deadline(at)
        let simultaneous = 0
        for (const h of activeTracks(pattern,step,seeded(work.doc.seed,index))) {
          // The physical instrument already sounded this overdub. Let it
          // enter the loop on the next pass, even for an early, short tap.
          if (this.recorded.get(h.track.note) === index) {
            this.stats.overdubs++
            continue
          }
          const gate = duration * h.duration / 100
          if (route(h.track.instrument,midi.hasOutput)==='midi') {
            if (!midi.hasOutput) return this.transport.stop('Connect MIDI output for '+h.track.name)
            const result = midi.schedule(h.track.note, prefs.channel, h.velocity, at, gate)
            if (result === 'error') return this.transport.stop('Output lost. Reconnect and restart.')
            if (result === 'busy') { this.stats.busy++; continue }
            this.stats.submitted++
            simultaneous++
          } else {
            this.stats.preview++
            if (!this.local.hit(h.track,h.velocity,audioStart,localGate(h,duration,straight)))
              return this.transport.stop('Sound unavailable for '+h.track.name+'. Check assignment and restart.')
          }
        }
        this.stats.stack = Math.max(this.stats.stack,simultaneous)
        if (this.state.click && step % subdivisions === 0)
          this.preview.hit(step % stepsPerBar ? 'Click' : 'Accent',100,at,45)
      },
      stopped: message => {
        this.auditionStops.forEach(stop=>stop())
        ++this.serial
        for (const timer of this.timers) clearTimeout(timer)
        this.timers.clear()
        this.recorded.clear()
        midi.panic()
        this.preview.stop()
        this.local.stop()
        this.pads.clear()
        this.set({pressed:new Set(),running:false,armed:false,message})
      },
    })
    let current=work.doc
    work.subscribe(() => {
      if (work.doc===current) return
      const replaced=work.doc.pattern.tracks.some(t=>t.instrument.clip &&
        this.local.bank.issue(t.instrument.clip) && t.instrument.source==='sample')
      current=work.doc
      this.local.bank.sync(current.pattern.tracks,replaced && !this.transport.running)
      const { bpm,swing } = work.doc.pattern
      this.transport.configure(bpm,swing)
    })
    midi.onInput = (entry,status) => {
      this.transport.receive(status,entry.timestamp)
      if(entry.note!==undefined && entry.gate) {
        const key='input-'+entry.channel+'-'+entry.note
        if(entry.gate==='off') this.local.release(key)
        else {
          const track=work.doc.pattern.tracks.find(t=>t.note===entry.note)
          let local:PadAttack['local']='disabled'
          if(!track) local='unassigned'
          else if(this.state.controller) {
            if(['sample','preview'].includes(track.instrument.source)) {
              this.local.release(key)
              local=this.local.hit(track,entry.velocity!,undefined,Infinity,key)?'triggered':'missing'
              if(local==='missing') this.set({message:'Local sound missing. Check the pad assignment.'})
            } else local='external'
          }
          // Deliver attacks independently of the frame-coalesced held-note set.
          const hit={note:entry.note,channel:entry.channel!,velocity:entry.velocity!,track,local}
          this.attacks.forEach(fn=>fn(hit))
        }
      }
      if (!this.state.armed || !this.transport.running || entry.gate !== 'on' ||
          entry.note === undefined || !byNote.has(entry.note)) return
      const position = this.transport.position(lengthOf(work.doc.pattern), entry.timestamp)
      if (!position.started && this.state.sync === 'follow') return
      const ordinal = this.transport.nearestOrdinal(entry.timestamp, work.doc.prefs.quantise)
      this.recorded.set(entry.note,ordinal)
      const index = ordinal % lengthOf(work.doc.pattern)
      const { note, velocity } = entry
      work.edit(doc => record(doc.pattern,index,note,velocity!))
    }
    midi.onRouteChange = () => {
      ++this.serial
      this.local.stop()
      if (this.transport.running || this.state.armed || this.timers.size || this.state.controller || this.pads.size) {
        this.transport.stop('MIDI route changed. Check devices and press Play again.')
      }
      this.set({sync:'notes',controller:false})
    }
  }

  toggleController = async () => {
    if(this.state.controller) {
      this.stop()
      this.set({controller:false})
      return
    }
    if(!this.midi.hasInput) return
    const token=this.serial
    try {
      const rows=this.workspace.doc.pattern.tracks.filter(t=>['sample','preview'].includes(t.instrument.source))
      if (!rows.length) throw Error('Assign a Sample or Preview source before enabling pad input.')
      await this.local.ready(rows,this.midi.hasOutput)
      if(token===this.serial && this.midi.hasInput) this.set({controller:true,message:''})
    } catch(error) {this.set({message:String(error)})}
  }
  leaveStudio=()=>{
    this.stop()
    this.set({controller:false})
  }
  press=(owner:string,note:number,channel:number,velocity:number)=>{
    const t=this.workspace.doc.pattern.tracks.find(t=>t.note===note)
    if(!t || t.instrument.source==='auto' || t.instrument.source==='midi') {
      if(t?.instrument.source==='midi' && !this.midi.hasOutput) return this.set({message:'Connect MIDI for '+t.name})
      return this.midi.press(owner,note,channel,velocity)
    }
    if(this.pads.has(owner)) return
    this.pads.set(owner,note)
    this.set({pressed:new Set(this.pads.values())})
    void this.localTap(t,velocity,owner)
  }
  release=(owner:string)=>{
    this.midi.release(owner)
    if(this.pads.delete(owner)) {
      this.local.release(owner)
      this.set({pressed:new Set(this.pads.values())})
    }
  }
  releaseAll=()=>{
    this.midi.releaseAll()
    for (const owner of this.pads.keys()) this.release(owner)
  }
  private async localTap(t:Track,velocity:number,owner?:string) {
    const token=this.serial
    try {
      await this.local.ready([t],this.midi.hasOutput)
      if(token!==this.serial) return
      this.local.hit(t,velocity,undefined,owner && this.pads.has(owner)?Infinity:300,owner)
    } catch(error) {this.set({message:String(error)})}
  }

  sync(value: Sync) {
    this.stop()
    this.set({sync:value})
  }
  arm = () => {
    if (this.midi.hasInput) this.set({armed:!this.state.armed,message:''})
  }
  click = async () => {
    try {
      if (!this.state.click) await this.preview.ready()
      this.set({click:!this.state.click})
    } catch { this.set({message:'Metronome audio unavailable.'}) }
  }

  play = async () => {
    this.auditionStops.forEach(stop=>stop())
    if (this.transport.running) this.stop()
    if (!this.workspace.snapshot().ready) return
    if (this.state.sync === 'master' && !this.midi.hasOutput)
      return this.set({message:'Connect MIDI output for Studio master.'})
    if (this.state.sync === 'follow' && !this.midi.hasInput)
      return this.set({message:'Connect MIDI input for hardware master.'})
    const token = ++this.serial
    const output=this.midi.hasOutput
    const rows=audible(this.workspace.doc.pattern)
    const missing=rows.find(t=>t.instrument.source==='midi'&&!output)
    if (missing) return this.set({message:'Connect MIDI output for '+missing.name+' or mute it.'})
    const local=this.workspace.doc.pattern.tracks.filter(t=>route(t.instrument,output)!=='midi' &&
      (t.instrument.source!=='sample'||rows.includes(t)))
    try {
      if(this.state.click) await this.preview.ready()
      if(local.length || this.workspace.doc.pattern.tracks.some(t=>t.instrument.source==='sample')) await this.local.ready(local,output)
    } catch(error) {return this.set({message:String(error)})}
    if (token !== this.serial) return
    this.stats = counters()
    this.set({running:true,message:''})
    this.transport.play(this.state.sync)
  }
  stop = () => this.transport.stop()
  toggle = () => this.state.running ? this.stop() : void this.play()
  panic = () => { this.stop(); this.set({sync:'notes',controller:false,message:'Stopped · notes released where connected'}) }
  background = () => { this.transport.stop('Page hidden. Press Play to restart.');this.set({controller:false}) }
  close = () => { this.stop(); this.preview.close(); this.local.close() }

  audition = async (track: Track) => {
    const { channel,velocity } = this.workspace.doc.prefs
    if (route(track.instrument,this.midi.hasOutput)!=='midi') return this.localTap(track,velocity)
    if (!this.midi.hasOutput) return this.set({message:'Connect MIDI output for '+track.name})
    const key = 'audition-' + ++this.auditionId
    this.midi.press(key,track.note,channel,velocity)
    const timer = setTimeout(() => {
      this.timers.delete(timer)
      this.midi.release(key)
    },180)
    this.timers.add(timer)
  }
}
