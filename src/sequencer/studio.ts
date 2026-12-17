import { MidiSession } from '../midi/session.ts'
import { byNote } from '../midi/profile.ts'
import { Preview } from '../audio/preview.ts'
import { Workspace } from './library.ts'
import { activeTracks, lengthOf, record, type Track } from './pattern.ts'
import { Transport, subdivisions, stepsPerBar, type Sync } from './timing.ts'

function counters() {
  return { submitted:0, busy:0, overdubs:0, stack:0, preview:0 }
}

export class Studio {
  stats = counters()
  readonly midi: MidiSession
  readonly workspace = new Workspace()
  readonly transport: Transport
  private preview = new Preview()
  private serial = 0
  private auditionId = 0
  private recorded = new Map<number, number>()
  private timers = new Set<ReturnType<typeof setTimeout>>()
  private state = {
    sync: 'notes' as Sync, running:false, armed:false, click:false, message:'',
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
    this.transport = new Transport({
      readyAt: () => midi.readyAt,
      flush: (now,limit) => {
        if (!midi.flush(now, limit)) this.transport.stop('Output unavailable. Check your MIDI route.')
      },
      pulse: at => {
        if (!midi.clock(at)) this.transport.stop('Clock output lost.')
      },
      step: ({ at,index,duration }) => {
        const { pattern, prefs } = work.doc
        const step = index % lengthOf(pattern)
        let simultaneous = 0
        for (const h of activeTracks(pattern,step)) {
          // The physical instrument already sounded this overdub. Let it
          // enter the loop on the next pass, even for an early, short tap.
          if (this.recorded.get(h.track.note) === index) {
            this.stats.overdubs++
            continue
          }
          const gate = duration * h.duration / 100
          if (midi.hasOutput) {
            const result = midi.schedule(h.track.note, prefs.channel, h.velocity, at, gate)
            if (result === 'error') return this.transport.stop('Output lost. Reconnect and restart.')
            if (result === 'busy') { this.stats.busy++; continue }
            this.stats.submitted++
            simultaneous++
          } else {
            this.stats.preview++
            this.preview.hit(h.track.voice, h.velocity, at, gate)
          }
        }
        this.stats.stack = Math.max(this.stats.stack,simultaneous)
        if (this.state.click && step % subdivisions === 0)
          this.preview.hit(step % stepsPerBar ? 'Click' : 'Accent',100,at,45)
      },
      stopped: message => {
        ++this.serial
        for (const timer of this.timers) clearTimeout(timer)
        this.timers.clear()
        this.recorded.clear()
        midi.panic()
        this.preview.stop()
        this.set({running:false,armed:false,message})
      },
    })
    work.subscribe(() => {
      const { bpm,swing } = work.doc.pattern
      this.transport.configure(bpm,swing)
    })
    midi.onInput = (entry,status) => {
      this.transport.receive(status,entry.timestamp)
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
      if (this.transport.running || this.state.armed || this.timers.size) {
        this.transport.stop('MIDI route changed. Check devices and press Play again.')
      }
      this.set({sync:'notes'})
    }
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
    if (this.transport.running) this.stop()
    if (!this.workspace.snapshot().ready) return
    if (this.state.sync === 'master' && !this.midi.hasOutput)
      return this.set({message:'Connect MIDI output for Studio master.'})
    if (this.state.sync === 'follow' && !this.midi.hasInput)
      return this.set({message:'Connect MIDI input for hardware master.'})
    const token = ++this.serial
    if (!this.midi.hasOutput || this.state.click) {
      try { await this.preview.ready() } catch { return this.set({message:'Browser audio unavailable.'}) }
    }
    if (token !== this.serial) return
    this.stats = counters()
    this.set({running:true,message:''})
    this.transport.play(this.state.sync)
  }
  stop = () => this.transport.stop()
  toggle = () => this.state.running ? this.stop() : void this.play()
  panic = () => { this.stop(); this.set({sync:'notes',message:'Stopped · notes released where connected'}) }
  background = () => this.transport.stop('Page hidden. Press Play to restart.')
  close = () => { this.stop(); this.preview.close() }

  audition = async (track: Track) => {
    const { channel,velocity } = this.workspace.doc.prefs
    if (!this.midi.hasOutput) {
      const token = this.serial
      try {
        await this.preview.ready()
        if (token === this.serial) this.preview.hit(track.voice,velocity,performance.now(),300)
      } catch { this.set({message:'Local drum preview unavailable.'}) }
      return
    }
    const key = 'audition-' + ++this.auditionId
    this.midi.press(key,track.note,channel,velocity)
    const timer = setTimeout(() => {
      this.timers.delete(timer)
      this.midi.release(key)
    },180)
    this.timers.add(timer)
  }
}
