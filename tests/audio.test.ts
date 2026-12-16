import { test } from 'node:test'
import assert from 'node:assert/strict'
import { AudioMonitor, options, capture, unsafe, type Device } from '../src/audio/monitor.ts'

const ep: Device = { deviceId:'ep', groupId:'te', kind:'audioinput', label:'EP-133' }
const speakers: Device = { deviceId:'mac', groupId:'apple', kind:'audiooutput', label:'Mac mini Speakers' }
const mic: Device = { ...ep, deviceId:'mic', groupId:'other', label:'Built-in Microphone' }
const loop: Device = { ...ep, kind:'audiooutput', deviceId:'loop' }
const fallback: Device = { ...speakers, deviceId:'default', label:'Default - Mac mini Speakers' }

test('prefer unique hardware and explicit speakers, guard same-group and default feedback', () => {
  const list = [mic, ep, loop, fallback, speakers]
  assert.equal(options(list, true).preferredInput, ep)
  assert.equal(options(list, true).preferredOutput, speakers)
  assert.equal(options(list, false).preferredOutput, fallback)
  assert.equal(options([mic], true).preferredInput, undefined)
  assert.equal(options([ep, ep], true).preferredInput, undefined)
  assert.ok(unsafe(ep, loop))
  assert.ok(unsafe(ep, { ...loop, label:'unknown' }))
  assert.ok(unsafe(ep, { ...fallback, label:'Default - EP-133' }))
  assert.ok(!unsafe(ep, speakers))
  assert.deepEqual(capture('ep').audio, { deviceId:{exact:'ep'},channelCount:{ideal:2},
    latency:{ideal:0},noiseSuppression:false,autoGainControl:false,echoCancellation:false })
})

test('permission rejection and closed routes never substitute a microphone', async () => {
  let devices = [ep, speakers, loop]
  let requests = 0
  const media = { enumerateDevices: async () => devices, getUserMedia: async () => {
    requests++
    throw new DOMException('denied','NotAllowedError')
  } } as unknown as MediaDevices
  const monitor = new AudioMonitor(media, undefined, true)
  await monitor.scan()
  assert.match(monitor.snapshot().error, /denied/)
  await monitor.refresh()
  monitor.select('output','loop')
  await monitor.start()
  assert.match(monitor.snapshot().error,/Feedback/)
  devices = [mic, speakers]
  await monitor.refresh()
  assert.equal(monitor.snapshot().input,'ep')
  await monitor.start()
  assert.equal(requests,1)
})

test('stop during permission prompt closes the graph and stops late tracks', async () => {
  const stream = Promise.withResolvers<MediaStream>()
  const requested = Promise.withResolvers<void>()
  let closed = 0, stopped = 0
  const media = { enumerateDevices:async () => [ep, fallback], getUserMedia:() => {
    requested.resolve()
    return stream.promise
  } } as unknown as MediaDevices
  const monitor = new AudioMonitor(media, () => ({ resume:async () => {}, close:async () => { closed++ } } as AudioContext), false)
  await monitor.refresh()
  const start = monitor.start()
  await requested.promise
  monitor.stop()
  stream.resolve({ getTracks: () => [{stop:() => stopped++}] } as unknown as MediaStream)
  await start
  assert.equal(closed,1)
  assert.equal(stopped,1)
  assert.equal(monitor.snapshot().phase,'idle')
})
