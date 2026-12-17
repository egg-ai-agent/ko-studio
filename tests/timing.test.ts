import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Transport, type Clock, type Tick, horizon, stepMs, swingDelay } from '../src/sequencer/timing.ts'

class Time implements Clock {
  ms = 0
  fn?: () => void
  now = () => this.ms
  wake(fn: () => void) {
    this.fn = fn
    return () => { this.fn = undefined }
  }
  run(to: number) {
    while (this.ms < to) { this.ms = Math.min(to, this.ms + 10); this.fn?.() }
  }
}

function setup() {
  const time = new Time()
  const steps: Tick[] = [], pulses: number[] = [], stops: string[] = []
  const transport = new Transport({
    pulse(at) { assert.ok(at - time.ms <= horizon); pulses.push(at) },
    step(t) { assert.ok(t.at - time.ms <= horizon); steps.push(t) },
    stopped(s) { stops.push(s) }, flush() {},
  }, time)
  return { time, steps, pulses, stops, transport }
}

test('ten minutes at 126 uses anchored 24 PPQN and bounded lookahead without cumulative drift', () => {
  const { time, steps, pulses, transport } = setup()
  transport.play('master')
  time.run(600000)
  assert.equal(pulses.length, 126 * 10 * 24 + 1)
  assert.equal(steps.length, 126 * 10 * 4 + 1)
  assert.equal(steps.at(-1)?.at, 600032)
  for (const [i,t] of pulses.entries()) assert.ok(Math.abs(t - 32 - i * 60000 / 126 / 24) < 1e-8)
})

test('position tracks beats, ticks, bars and 16/32/64 step wraps', () => {
  const { transport, time } = setup()
  transport.configure(120,50)
  transport.play()
  time.run(32 + 2000 + 500)
  assert.equal(transport.position(16).index,4)
  assert.equal(transport.position(32).bar,2)
  assert.equal(transport.position(64).beat,2)
  assert.equal(transport.position(64).tick,480)
  time.run(32 + 8000)
  assert.equal(transport.position(64).index,0)
  assert.equal(transport.nearest(16, time.ms - 10, 1),0)
})

test('swing delays alternate steps, preserves pair length and tempo changes have no duplicate indices', () => {
  const { time, transport, steps, pulses } = setup()
  transport.configure(120,60)
  assert.equal(swingDelay(1,60,stepMs(120)),25)
  transport.play()
  time.run(300)
  assert.deepEqual(steps.map(s => s.at),[32,182,282])
  transport.configure(240,50)
  time.run(800)
  assert.ok(steps.every((t,i) => t.index === i))
  assert.equal(steps.at(-1)!.duration,62.5)
  assert.deepEqual(pulses,[])
  assert.throws(() => transport.configure(241, 50))
})

test('restart discards stale callbacks, stop is final and a sleep gap fails closed', () => {
  const { time, steps, transport, stops } = setup()
  transport.play()
  const stale = time.fn!
  time.run(120)
  transport.restart()
  stale()
  time.run(180)
  assert.deepEqual(steps.map(s => s.index),[0,1,0])
  time.ms += 1000
  time.fn!()
  assert.equal(transport.running,false)
  assert.match(stops.at(-1)!,/interrupted/)
  transport.play()
  transport.stop()
  assert.equal(time.fn,undefined)
})

test('clock follower counts incoming pulses, estimates tempo, avoids echo and stops after loss', () => {
  const { time, steps, pulses, transport, stops } = setup()
  transport.play('follow')
  for (let i = 0; i <= 24; i++) {
    time.run(i * 60000 / 120 / 24)
    transport.receive(0xf8, time.ms)
  }
  assert.equal(steps.length,5)
  assert.equal(pulses.length,0)
  assert.equal(transport.bpm,120)
  assert.equal(transport.follower.stability,'Stable')
  time.run(1020)
  assert.equal(transport.running,false)
  assert.match(stops.at(-1)!,/lost/)
  transport.receive(0xf8,time.ms)
  assert.equal(steps.length,5)
})

test('a sixfold speed change cannot overtake an already delayed offbeat', () => {
  const {transport,time,steps} = setup()
  transport.configure(40,70)
  transport.play()
  time.run(390)
  transport.configure(240,70)
  time.run(1150)
  assert.deepEqual(steps.slice(0,3).map(t=>t.at),[32,557,782])
  assert.ok(steps.every((s,i)=>s.index===i && (!i || s.at>steps[i-1].at)))
  assert.equal(steps[4].at,907)
})

test('late slots are counted and skipped instead of retriggered in a burst',()=>{
  const {time,transport,steps}=setup()
  transport.play()
  time.ms=195
  time.fn!()
  assert.equal(transport.lateSteps,1)
  assert.equal(steps.length,1)
  transport.restart()
  assert.equal(transport.lateSteps,0)
})
