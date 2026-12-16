import { decode, hex, notePacket, type Message, type Packet } from './codec.ts'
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

export const historyLimit = 160

export class MidiSession {
  private access?: Access
  private revision = 0
  private phase: 'idle' | 'requesting' | 'enabled' = 'idle'
  private error = ''
  private history: Entry[] = []
  private lastNote?: Entry
  private sequence = 0
  private held = new Map<string, Voice>()
  private received = new Map<number, number>()
  private listeners = new Set<() => void>()

  private input = new Route<Input>(this.notify.bind(this), port => {
    port.onmidimessage = null
    this.received.clear()
  }, port => {
    port.onmidimessage = ({ data, timeStamp }) => {
      if (port === this.input.current && data?.length) this.record('IN', data, timeStamp)
    }
  })

  private output = new Route<Output>(this.notify.bind(this), () => this.releaseAll(), () => {
    this.releaseAll()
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
    this.releaseAll()
    this.input.disconnect()
    this.output.disconnect()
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
    this.notify()
  }

  private send(port: Output | undefined, packet: Packet) {
    if (port) {
      try {
        if (port.state !== 'connected' || port.connection !== 'open') throw new Error()
        port.send(packet)
      } catch {
        this.error = 'MIDI output interrupted. Check for held sounds on the device and reconnect.'
        this.notify()
        return false
      }
    }
    this.record(port ? 'OUT' : 'SIM', packet)
    return true
  }

  press(source: string, note: number, channel: number, velocity: number) {
    if (this.held.has(source)) return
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
