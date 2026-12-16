import { isEP133 } from './profile.ts'

export type Direction = 'input' | 'output'
export type Port = Pick<MIDIPort, 'id' | 'name' | 'state' | 'open' | 'close' | 'connection'>
export type Input = Port & Pick<MIDIInput, 'onmidimessage'>
export type Output = Port & Pick<MIDIOutput, 'send'> & { clear?: () => void }
export interface Access {
  inputs: ReadonlyMap<string, Input>
  outputs: ReadonlyMap<string, Output>
  onstatechange: MIDIAccess['onstatechange']
}

export function requestAccess(): Promise<Access> {
  if (!window.isSecureContext) throw new Error('Open KO Studio on localhost or HTTPS for MIDI access.')
  if (!navigator.requestMIDIAccess) throw new Error('Web MIDI is unavailable. Open this page in desktop Chrome.')
  return navigator.requestMIDIAccess({ sysex: false })
}

function close(port: Port) {
  void port.close().catch(() => { /* A removed device may already be unavailable. */ })
}

export class Route<T extends Port> {
  // undefined searches for a unique EP-133. The empty string explicitly disables a route.
  private selected?: string
  private pending?: T
  private failed?: T
  private revision = 0
  private choices: T[] = []
  private onChange: () => void
  private onDrop: (port: T) => void
  private onReady: (port: T) => void
  current?: T
  error = ''

  constructor(onChange: () => void, onDrop: (port: T) => void, onReady: (port: T) => void) {
    this.onChange = onChange
    this.onDrop = onDrop
    this.onReady = onReady
  }

  snapshot() {
    return {
      selected: this.selected,
      name: this.current ? this.current.name || this.current.id : '',
      opening: !!this.pending,
      error: this.error,
      choices: this.choices.map(({ id, name }) => ({ id, name: name || id })),
    }
  }

  select(id?: string) {
    this.selected = id
    this.failed = undefined
    this.error = ''
  }

  private reset() {
    ++this.revision
    const old = this.current
    this.current = this.pending = this.failed = undefined
    this.error = ''
    if (old) {
      this.onDrop(old)
      close(old)
    }
  }

  refresh(ports: ReadonlyMap<string, T>) {
    this.choices = [...ports.values()].filter(port => port.state === 'connected')
    if (this.selected === undefined) {
      const matches = this.choices.filter(port => isEP133(port.name))
      if (matches.length === 1) this.selected = matches[0].id
    }

    const target = this.choices.find(port => port.id === this.selected)
    // Opening and closing also fire statechange. Don't reopen on our own events.
    if (target && (target === this.pending || target === this.failed ||
      (target === this.current && target.connection === 'open'))) return
    this.reset()
    if (!target) return

    this.pending = target
    const revision = this.revision
    void target.open().then(() => {
      if (revision !== this.revision) {
        if (target !== this.current && target !== this.pending) close(target)
        return
      }
      this.pending = undefined
      if (target.state === 'connected' && target.connection === 'open') {
        this.current = target
        this.onReady(target)
      } else {
        this.failed = target
        this.error = 'Port unavailable. Retry the connection.'
      }
      this.onChange()
    }).catch(() => {
      if (revision !== this.revision) return
      this.pending = undefined
      this.failed = target
      this.error = 'Could not open the port. Check the cable and reconnect.'
      this.onChange()
    })
  }

  disconnect() {
    this.reset()
    this.select()
    this.choices = []
  }
}
