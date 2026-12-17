export const ppqn = 96
export const pulses = 24
export const beatsPerBar = 4
export const subdivisions = 4
export const stepsPerBar = beatsPerBar * subdivisions
const perStep = pulses / subdivisions
export const horizon = 42
export type Sync = 'notes' | 'master' | 'follow'
export const tempoMs = (bpm: number) => 60000 / bpm
export const stepMs = (bpm: number) => tempoMs(bpm) / subdivisions
export const swingDelay = (step: number, swing: number, duration: number) =>
  step % 2 ? duration * (swing - 50) / 50 : 0

export interface Clock {
  now(): number
  wake(callback: () => void, delay: number): () => void
}
export const realTime: Clock = {
  now: () => performance.now(),
  wake(fn, delay) {
    const id = setTimeout(fn, delay)
    return () => clearTimeout(id)
  },
}

export interface Tick {
  index: number
  at: number
  duration: number
  straight: number
}

export interface Hooks {
  readyAt?(): number
  step(tick: Tick): void
  pulse(at: number): void
  stopped(reason: string): void
  flush(now: number, limit: number): void
}

export class Follower {
  private times: number[] = []
  bpm = 0
  jitter = 0
  get last() { return this.times.at(-1) }
  get stability() {
    return this.times.length < 13 ? 'Acquiring' : this.jitter < 2.5 ? 'Stable' : 'Variable'
  }
  observe(at: number) {
    if (this.last !== undefined && at < this.last) return false
    this.times.push(at)
    if (this.times.length > 25) this.times.shift()
    const intervals = this.times.length - 1
    if (intervals >= 3) {
      const mean = (at - this.times[0]) / intervals
      if (mean > 0) {
        this.bpm = 60000 / (mean * pulses)
        this.jitter = Math.sqrt(this.times.slice(1).reduce((sum,t,i) =>
          sum + (t - this.times[i] - mean) ** 2, 0) / intervals)
      }
    }
    return true
  }
}

// Pulse deadlines derive from an anchor, never from the preceding timer wakeup.
export class Transport {
  private clock: Clock
  private hooks: Hooks
  private cancel?: () => void
  private generation = 0
  private origin = 0
  private originPulse = 0
  private period = tempoMs(126) / pulses
  private next = 0
  private queue: Tick[] = []
  private positions: Tick[] = []
  private lastWake = 0
  private waitingSince = 0
  private active = false
  private tempo = 126
  private shuffle = 50
  private mode: Sync = 'notes'
  lateSteps = 0
  follower = new Follower()
  get running() { return this.active }
  get source() { return this.mode }
  get bpm() { return this.mode === 'follow' && this.follower.bpm || this.tempo }
  constructor(hooks: Hooks, clock: Clock = realTime) {
    this.hooks = hooks
    this.clock = clock
  }

  configure(bpm: number, swing: number) {
    if (!(bpm >= 40 && bpm <= 240 && swing >= 50 && swing <= 70)) throw RangeError('Timing out of range')
    this.tempo = bpm
    this.shuffle = swing
  }

  private deadline(pulse: number) {
    return this.origin + (pulse - this.originPulse) * this.period
  }

  play(mode: Sync = 'notes') {
    if (this.active) this.stop()
    this.mode = mode
    this.active = true
    this.next = this.originPulse = 0
    this.waitingSince = this.lastWake = this.clock.now()
    this.origin = Math.max(this.lastWake, this.hooks.readyAt?.() ?? 0) + 32
    this.period = tempoMs(this.tempo) / pulses
    this.lateSteps = 0
    this.follower = new Follower()
    const generation = ++this.generation
    const pump = () => {
      if (!this.active || generation !== this.generation) return
      const now = this.clock.now()
      if (now - this.lastWake > 250) return this.stop('Timing interrupted. Press Play to restart.')
      this.lastWake = now
      if (this.mode === 'follow') {
        const last = this.follower.last
        if (last !== undefined ? now - last > 500 : now - this.waitingSince > 10000) {
          return this.stop('Clock lost. Check setting 102 and press Play to re-arm.')
        }
      } else {
        while (this.active && this.deadline(this.next) <= now + horizon) {
          const at = this.deadline(this.next)
          const pulse = this.next++
          // Finish the previous swing pair before changing slope. A large
          // speed-up cannot overtake an already delayed offbeat.
          if (pulse % (2 * perStep) === 0 && this.period !== tempoMs(this.tempo) / pulses) {
            this.origin = at
            this.originPulse = pulse
            this.period = tempoMs(this.tempo) / pulses
          }
          // Never burst stale ticks or notes after a late browser wakeup.
          if (at < now - 4) {
            if (pulse % perStep === 0) this.lateSteps++
            continue
          }
          if (this.mode === 'master') this.hooks.pulse(at)
          if (pulse % perStep === 0) this.enqueue(pulse / perStep, at)
        }
      }
      this.dispatch(now)
      if (this.active && generation === this.generation) this.cancel = this.clock.wake(pump, 10)
    }
    pump()
  }

  restart() { this.play(this.mode) }

  stop(reason = '') {
    this.active = false
    this.generation++
    this.cancel?.()
    this.queue = []
    this.positions = []
    this.hooks.stopped(reason)
  }

  receive(status: number, timestamp: number) {
    if (!this.active || this.mode !== 'follow') return
    if (status === 0xfc) return this.stop('Incoming Stop. Press Play to re-arm.')
    if (status !== 0xf8) return
    if (this.follower.last !== undefined && timestamp - this.follower.last > 500) {
      return this.stop('Clock lost. Press Play to re-arm.')
    }
    if (!this.follower.observe(timestamp)) return
    const pulse = this.next++
    if (pulse % perStep !== 0) return
    this.enqueue(pulse / perStep, timestamp)
    this.dispatch(this.clock.now())
  }

  private enqueue(index: number, at: number) {
    const duration = this.mode === 'follow'
      ? stepMs(Math.min(240, Math.max(40, this.bpm))) : this.period * perStep
    const shift = swingDelay(index, this.shuffle, duration)
    const tick = { index, straight:duration, at: at + shift, duration: duration + (index % 2 ? -shift : swingDelay(1, this.shuffle, duration)) }
    this.queue.push(tick)
    this.positions.push(tick)
    if (this.positions.length > 16) this.positions.shift()
  }

  private dispatch(now: number) {
    const limit = now + horizon
    this.hooks.flush(now, limit)
    while (this.active && this.queue.length && this.queue[0].at <= limit) {
      const tick = this.queue.shift()!
      if (tick.at >= now - (this.mode === 'follow' ? 35 : 5)) this.hooks.step(tick)
      else this.lateSteps++
    }
    this.hooks.flush(now, limit)
  }

  position(length: number, now = this.clock.now()) {
    const tick = this.positions.findLast(t => t.at <= now)
    const index = tick ? tick.index % length : 0
    const fraction = tick ? Math.max(0, Math.min(.9999, (now - tick.at) / tick.duration)) : 0
    return { index, ordinal:tick?.index ?? 0, started: !!tick, bar: Math.floor(index / stepsPerBar) + 1,
      beat: Math.floor(index / subdivisions) % beatsPerBar + 1,
      tick: Math.floor((index + fraction) * ppqn / subdivisions), fraction }
  }

  nearestOrdinal(now: number, quantise: 1 | 2 | 4) {
    const { ordinal, fraction } = this.position(stepsPerBar, now)
    return Math.round((ordinal + fraction) / quantise) * quantise
  }

  nearest(length: number, now: number, quantise: 1 | 2 | 4) {
    return this.nearestOrdinal(now, quantise) % length
  }
}
