import { isEP133 } from '../midi/profile.ts'

export type Device = Pick<MediaDeviceInfo, 'kind'|'deviceId'|'label'|'groupId'>
type Routable = AudioContext & { setSinkId?: (id: string) => Promise<void>, sinkId?: string }
type Capture = MediaTrackSettings & { latency?: number }
type Phase = 'idle'|'scanning'|'starting'|'live'
export type Peaks = [number, number]
export const silence: Peaks = [0, 0]

export function options(devices: Device[], explicit: boolean) {
  const inputs = devices.filter(d => d.kind === 'audioinput' && d.label && d.deviceId && d.deviceId !== 'default')
  const outputs = devices.filter(d => d.kind === 'audiooutput' && d.label && d.deviceId &&
    (explicit || d.deviceId === 'default'))
  const matches = inputs.filter(d => isEP133(d.label))
  const speakers = outputs.find(d => /mac mini speakers/i.test(d.label) && d.deviceId !== 'default')
  return { inputs, outputs, preferredInput: matches.length === 1 ? matches[0] : undefined,
    preferredOutput: speakers ?? outputs.find(d => d.deviceId === 'default') }
}

export function unsafe(input: Device, output: Device) {
  return isEP133(output.label) || !!input.groupId && output.groupId === input.groupId
}

export function capture(id: string): MediaStreamConstraints {
  const audio: MediaTrackConstraints & { latency: { ideal: number } } = {
    deviceId: { exact: id }, channelCount: { ideal: 2 }, latency: { ideal: 0 },
    autoGainControl: false, echoCancellation: false, noiseSuppression: false,
  }
  return { audio, video: false }
}

interface State {
  phase: Phase
  error: string
  inputs: Device[]
  outputs: Device[]
  input: string
  output: string
  gain: number
  mute: boolean
  settings?: Capture
  base?: number
  latency?: number
}

function end(stream?: MediaStream) {
  for (const track of stream?.getTracks() ?? []) track.stop()
}

function describe(error: unknown) {
  if (error instanceof Error) {
    if (error.name === 'NotAllowedError') return 'Audio access denied. Allow microphone access in Chrome and macOS, then scan again.'
    if (['OverconstrainedError','NotFoundError'].includes(error.name)) return 'Selected device unavailable. Reconnect and scan again.'
    return error.message
  }
  return 'Could not open audio. Check permissions and devices.'
}

export class AudioMonitor {
  private media?: MediaDevices
  private create: () => Routable
  readonly explicit: boolean
  private stream?: MediaStream
  private context?: Routable
  private level?: GainNode
  private meter?: AudioWorkletNode
  private generation = 0
  private scanId = 0
  private listeners = new Set<() => void>()
  private state: State = {
    phase: 'idle', error: '', inputs: [], outputs: [], input: '', output: '',
    gain: 15, mute: false,
  }
  onPeak: (values: Peaks) => void = () => {}

  constructor(media?: MediaDevices, create = () => new AudioContext({ latencyHint: 'interactive' }),
    explicit = typeof AudioContext !== 'undefined' && 'setSinkId' in AudioContext.prototype) {
    this.media = media
    this.create = create
    this.explicit = explicit
  }

  snapshot = () => this.state
  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  private set(patch: Partial<State>) {
    this.state = { ...this.state, ...patch }
    this.listeners.forEach(fn => fn())
  }

  watch() {
    this.media?.addEventListener('devicechange', this.changed)
    void this.refresh()
    return () => {
      this.media?.removeEventListener('devicechange', this.changed)
      this.stop()
      this.scanId++
    }
  }

  private changed = () => {
    // A default sink can change underneath an open graph. Disconnect first.
    if (this.state.phase === 'live' || this.state.phase === 'starting') {
      this.stop('Audio devices changed. Check the route and restart monitoring.')
    }
    void this.refresh()
  }

  async refresh() {
    const scan = ++this.scanId
    try {
      if (!this.media) throw new Error('Use Chrome on localhost or HTTPS for audio.')
      const devices = await this.media.enumerateDevices()
      if (scan !== this.scanId) return
      const { inputs, outputs, preferredInput, preferredOutput } = options(devices, this.explicit)
      const previous = this.state
      // Keep missing IDs selected, never silently switch devices.
      this.set({ inputs, outputs, input: previous.input || preferredInput?.deviceId || '',
        output: previous.output || preferredOutput?.deviceId || '' })
    } catch (error) {
      if (scan === this.scanId) this.set({ error: describe(error) })
    }
  }

  async scan() {
    if (!this.media || this.state.phase !== 'idle') return
    const token = ++this.generation
    this.set({ phase: 'scanning', error: '' })
    try {
      // Browsers hide device labels before permission. Never connect this probe to a graph.
      if (!this.state.inputs.length) end(await this.media.getUserMedia({ audio: true, video: false }))
      if (token !== this.generation) return
      await this.refresh()
      if (token === this.generation) this.set({ phase: 'idle' })
    } catch (error) {
      if (token === this.generation) this.stop(describe(error))
    }
  }

  select(side: 'input'|'output', value: string) {
    if (this.state.phase !== 'idle') this.stop()
    this.set({ [side]: value, error: '' })
  }

  volume(gain: number, mute: boolean) {
    if (!Number.isFinite(gain)) return
    gain = Math.max(0, Math.min(100, gain))
    this.set({ gain, mute })
    if (this.context) this.level?.gain.setTargetAtTime(mute ? 0 : gain / 100, this.context.currentTime, .008)
  }

  async start() {
    if (this.state.phase !== 'idle' || !this.media) return
    const { inputs, outputs } = this.state
    const input = inputs.find(d => d.deviceId === this.state.input)
    const output = outputs.find(d => d.deviceId === this.state.output)
    if (!input || !output) return this.stop('Choose available audio devices first.')
    if (unsafe(input, output)) return this.stop('Feedback risk. Choose a separate output such as Mac mini Speakers.')
    const token = ++this.generation
    this.set({ phase: 'starting', error: '', gain: Math.min(this.state.gain, 15) })
    try {
      const ctx = this.context = this.create()
      await ctx.resume()
      if (token !== this.generation) return
      if (output.deviceId !== 'default') {
        if (!ctx.setSinkId) throw new Error('Select Mac mini Speakers as the macOS default output.')
        await ctx.setSinkId(output.deviceId)
      }
      if (token !== this.generation) return
      const stream = await this.media.getUserMedia(capture(input.deviceId))
      if (token !== this.generation) { end(stream); return }
      this.stream = stream
      const track = stream.getAudioTracks()[0]
      if (!track || track.readyState !== 'live') throw new Error('Audio input ended. Reconnect and restart.')
      const settings: Capture = track.getSettings()
      if (settings.deviceId !== input.deviceId || (isEP133(input.label) && !isEP133(track.label))) {
        throw new Error('Input identity changed. Monitoring stopped.')
      }
      const lost = () => {
        if (this.generation === token) this.stop('Audio route interrupted. Check devices and restart.')
      }
      track.addEventListener('ended', lost)
      ctx.addEventListener('sinkchange', () => {
        if (ctx.sinkId !== (output.deviceId === 'default' ? '' : output.deviceId)) lost()
      })
      await ctx.audioWorklet.addModule('/peak-meter.js')
      if (token !== this.generation) return
      const devices = await this.media.enumerateDevices()
      if (token !== this.generation) return
      const current = devices.find(d => d.kind === 'audiooutput' && d.deviceId === output.deviceId)
      if (!current || current.label !== output.label || unsafe(input, current)) return lost()
      const source = ctx.createMediaStreamSource(stream)
      const level = this.level = ctx.createGain()
      level.gain.value = 0
      const meter = this.meter = new AudioWorkletNode(ctx, 'ko-peaks', { numberOfOutputs: 0 })
      meter.port.onmessage = event => { if (token === this.generation) this.onPeak(event.data) }
      meter.onprocessorerror = lost
      source.connect(meter)
      source.connect(level).connect(ctx.destination)
      this.volume(this.state.gain, this.state.mute)
      this.set({ phase: 'live', settings, base: ctx.baseLatency, latency: ctx.outputLatency })
    } catch (error) {
      if (token === this.generation) this.stop(describe(error))
    }
  }

  stop(error = '') {
    ++this.generation
    this.level?.disconnect()
    this.meter?.port.close()
    end(this.stream)
    if (this.context) void this.context.close().catch(() => {})
    this.level = this.meter = this.stream = this.context = undefined
    this.onPeak(silence)
    this.set({ phase: 'idle', settings: undefined, error })
  }
}
