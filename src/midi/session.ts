import { decode, hex, notePacket, type Message, type Packet } from './codec.ts'
import { claimMidi } from './ownership.ts'
import { requestAccess, Route, type Access, type Direction, type Input, type Output } from './ports.ts'

export type Flow = 'IN' | 'OUT' | 'SIM'
export interface Entry extends Message {
  id: number
  flow: Flow
  timestamp: number
  bytes: string
}

interface Voice {
  note: number
  channel: number
  velocity: number
  port?: Output
}

interface Gate extends Voice {
  start: number
  end: number
  queuedOff: boolean
}

export const historyLimit = 160

export class MidiSession {
  private access?: Access
  private releaseClaim?: () => void
  private revision = 0
  private phase: 'idle' | 'requesting' | 'enabled' = 'idle'
  private error = ''
  private history: Entry[] = []
  private lastNote?: Entry
  private sequence = 0
  private held = new Map<string, Voice>()
  private received = new Map<number, number>()
  private scheduled: Gate[] = []
  private clockCount = 0
  private latestDeadline = 0
  private drain = 0
  get readyAt() { return this.drain }
  onInput: (entry: Entry, status: number) => void = () => {}
  onRouteChange: () => void = () => {}
  private listeners = new Set<() => void>()

  private input = new Route<Input>(this.notify.bind(this), port => {
    port.onmidimessage = null
    this.received.clear()
    this.onRouteChange()
  }, port => {
    port.onmidimessage = ({ data, timeStamp }) => {
      if (port === this.input.current && data?.length && data[0] !== 0xf0) this.record('IN', data, timeStamp)
    }
  })

  private output = new Route<Output>(this.notify.bind(this), port => {
    this.panic(port)
    this.onRouteChange()
  }, () => {
    this.panic()
    this.onRouteChange()
    this.error = ''
  })

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  private notify() {
    this.listeners.forEach(listener => listener())
  }

  snapshot() {
    return {
      phase: this.phase, error: this.error,
      input: this.input.snapshot(), output: this.output.snapshot(),
      history: this.history.slice(), lastNote: this.lastNote,
      incoming: new Set(this.received.values()),
      pressed: new Set([...this.held.values()].map(v => v.note)),
    }
  }

  async connect(request = requestAccess) {
    if (this.phase !== 'idle') return
    const revision = ++this.revision
    this.phase = 'requesting'
    this.error = ''
    this.notify()
    try {
      if (request === requestAccess) {
        const release = await claimMidi('shared')
        if (revision !== this.revision) return release()
        this.releaseClaim = release
      }
      const access = await request()
      if (revision !== this.revision) return
      this.access = access
      this.phase = 'enabled'
      access.onstatechange = this.refresh
      this.refresh()
    } catch (error) {
      if (revision !== this.revision) return
      this.disconnect()
      this.error = error instanceof Error && ['SecurityError', 'NotAllowedError'].includes(error.name)
        ? 'MIDI access blocked. Allow MIDI in site settings, then reconnect.'
        : error instanceof Error ? error.message : 'Could not access MIDI. Try again in Chrome.'
      this.notify()
    }
  }

  disconnect = () => {
    ++this.revision
    if (this.access) this.access.onstatechange = null
    this.access = undefined
    this.phase = 'idle'
    this.error = ''
    this.panic()
    this.onRouteChange()
    this.input.disconnect()
    this.output.disconnect()
    this.releaseClaim?.()
    this.releaseClaim = undefined
    this.notify()
  }

  select(direction: Direction, id?: string) {
    if (!this.access) return
    this[direction].select(id)
    this.refresh()
  }

  private refresh = () => {
    if (!this.access) return
    this.input.refresh(this.access.inputs)
    this.output.refresh(this.access.outputs)
    this.notify()
  }

  private record(flow: Flow, data: ArrayLike<number>, timestamp = performance.now()) {
    const entry: Entry = { ...decode(data), flow, timestamp, id: ++this.sequence, bytes: hex(data) }
    this.history.unshift(entry)
    if (this.history.length > historyLimit) this.history.pop()
    if (entry.gate === 'on') this.lastNote = entry
    if (flow === 'IN') {
      if (entry.channel && entry.gate && entry.note !== undefined) {
        const key = entry.channel * 128 + entry.note
        if (entry.gate === 'on') this.received.set(key, entry.note)
        else this.received.delete(key)
      }
      if (data[0] === 0xff) this.received.clear()
      if (entry.channel && (data[0] >> 4) === 11 && (data[1] === 120 || data[1] === 123)) {
        for (const key of this.received.keys()) {
          if (key >> 7 === entry.channel) this.received.delete(key)
        }
      }
    }
    if (flow === 'IN') this.onInput(entry, data[0])
    if (data[0] !== 0xf8 || ++this.clockCount % 24 === 0) this.notify()
  }

  private send(port: Output | undefined, packet: Packet | [0xf8], at?: number) {
    if (port) {
      try {
        if (port.state !== 'connected' || port.connection !== 'open') throw new Error()
        port.send(packet, at)
        if (at !== undefined) this.latestDeadline = Math.max(this.latestDeadline, at)
      } catch {
        this.error = 'MIDI output interrupted. Check for held sounds on the device and reconnect.'
        this.notify()
        return false
      }
    }
    this.record(port ? 'OUT' : 'SIM', packet, at)
    return true
  }

  get hasOutput() { return !!this.output.current }
  get hasInput() { return !!this.input.current }

  // Only real-time timing clock is allowed. No Start, Continue, Stop or SysEx.
  clock(at: number) {
    return !!this.output.current && this.send(this.output.current, [0xf8], at)
  }

  schedule(note: number, channel: number, velocity: number, start: number, length: number) {
    const packet = notePacket(true, channel, note, velocity)
    if (!Number.isFinite(start) || !Number.isFinite(length) || length <= 0) throw RangeError('Invalid gate')
    const same = (v: Voice) => v.channel === channel && v.note === note
    // First owner wins. An input is never echoed as a second immediate attack.
    if ([...this.held.values()].some(same) || this.received.has(channel * 128 + note) ||
        this.scheduled.some(g => same(g) && g.end > start)) return 'busy'
    const port = this.output.current
    if (start < this.drain) return 'busy'
    if (!this.send(port, packet, start)) return 'error'
    this.scheduled.push({ port, note, velocity, channel, start, end: start + length, queuedOff: false })
    return 'queued'
  }

  flush(now: number, limit: number) {
    for (const gate of this.scheduled) {
      if (!gate.queuedOff && gate.end <= limit) {
        if (!this.send(gate.port, notePacket(false, gate.channel, gate.note, gate.velocity), gate.end)) return false
        gate.queuedOff = true
      }
    }
    this.scheduled = this.scheduled.filter(g => !g.queuedOff || g.end > now)
    return true
  }

  panic(port = this.output.current) {
    let cleared = false
    if (port?.state === 'connected' && port.connection === 'open' && port.clear) {
      try { port.clear(); cleared = true } catch { this.error = 'Could not clear the MIDI queue.' }
    }
    const now = performance.now()
    for (const gate of this.scheduled) {
      if (gate.start > now && cleared || gate.queuedOff && gate.end <= now) continue
      // If queue cancellation is unavailable, follow any future attack with a release.
      const at = gate.start > now ? gate.start + 1 : undefined
      this.send(gate.port, notePacket(false, gate.channel, gate.note, gate.velocity), at)
    }
    this.drain = Math.max(this.drain, !cleared && this.latestDeadline > now ? this.latestDeadline + 2 : 0)
    this.latestDeadline = 0
    this.scheduled = []
    this.releaseAll()
  }

  press(source: string, note: number, channel: number, velocity: number) {
    if (performance.now() < this.drain || this.held.has(source) || this.scheduled.some(g => g.note === note &&
        g.channel === channel && g.end > performance.now())) return
    const packet = notePacket(true, channel, note, velocity)
    const port = this.output.current
    const existing = [...this.held.values()].find(v =>
      v.note === note && v.channel === channel && v.port === port)
    if (existing) {
      this.held.set(source, existing)
      return
    }
    if (this.send(port, packet)) {
      this.held.set(source, { note, channel, velocity, port })
      this.notify()
    }
  }

  release(source: string) {
    const voice = this.held.get(source)
    if (!voice) return
    this.held.delete(source)
    if ([...this.held.values()].includes(voice)) return
    const { port, channel, note, velocity } = voice
    this.send(port, notePacket(false, channel, note, velocity))
  }

  releaseAll = () => {
    for (const source of this.held.keys()) this.release(source)
  }

  clear = () => {
    this.history = []
    this.notify()
  }
}

export type SessionState = ReturnType<MidiSession['snapshot']>
