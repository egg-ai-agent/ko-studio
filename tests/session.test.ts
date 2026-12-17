import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Transport } from '../src/sequencer/timing.ts'
import { MidiSession, historyLimit } from '../src/midi/session.ts'
import type { Access, Input, Output } from '../src/midi/ports.ts'

class FakePort implements Input, Output {
  id: string
  name: string
  state: MIDIPortDeviceState = 'connected'
  connection: MIDIPortConnectionState = 'closed'
  onmidimessage: MIDIInput['onmidimessage'] = null
  sent: number[][] = []
  opens = 0

  constructor(id: string, name = 'EP-133') {
    this.id = id
    this.name = name
  }

  async open() {
    this.opens++
    this.connection = 'open'
    return this as unknown as MIDIPort
  }
  async close() {
    this.connection = 'closed'
    return this as unknown as MIDIPort
  }
  send(bytes: number[]) { this.sent.push(bytes) }
  receive(...data: number[]) {
    this.onmidimessage?.call(this as unknown as MIDIInput,
      { data: new Uint8Array(data), timeStamp: 123 } as MIDIMessageEvent)
  }
}

function setup() {
  const session = new MidiSession()
  const input = new FakePort('in')
  const output = new FakePort('out')
  const inputs = new Map([[input.id, input]])
  const outputs = new Map([[output.id, output]])
  const access: Access = { inputs, outputs, onstatechange: null }
  const connect = () => session.connect(async () => access)
  const change = async () => {
    access.onstatechange?.call(access as MIDIAccess, {} as MIDIConnectionEvent)
    await Promise.resolve()
  }
  return { session, input, output, inputs, outputs, access, connect, change }
}

test('preview is isolated from a later connection and never sends a delayed note', async () => {
  const { session, output, connect } = setup()
  session.press('tap', 39, 1, 127)
  assert.equal(session.snapshot().history[0].flow, 'SIM')
  await connect()
  session.release('tap')
  assert.deepEqual(output.sent, [])
  assert.equal(session.snapshot().pressed.size, 0)
})

test('ordinary MIDI never forwards identity metadata to the monitor or music engine', async () => {
  const { session, input, connect } = setup()
  await connect()
  session.onInput = () => assert.fail('SysEx routed to music engine')
  input.receive(0xf0, 0x7e, 51, 6, 2, 0xf7)
  assert.deepEqual(session.snapshot().history, [])
})

test('no probe, no echo, input is independent across channels and separate from held output', async () => {
  const { session, input, output, connect } = setup()
  await connect()
  input.receive(0x90, 36, 121)
  input.receive(0x91, 36, 22)
  input.receive(0x90, 36, 0)
  assert.equal(session.snapshot().lastNote?.timestamp, 123)
  assert.ok(session.snapshot().incoming.has(36))
  assert.deepEqual(output.sent, [])
  session.press('1', 36, 16, 100)
  input.receive(0x81, 36, 77)
  assert.equal(session.snapshot().incoming.size, 0)
  assert.ok(session.snapshot().pressed.has(36))
  session.disconnect()
  assert.deepEqual(output.sent, [[0x9f, 36, 100], [0x8f, 36, 0]])
  assert.equal(input.onmidimessage, null)
  assert.equal(output.connection, 'closed')
})

test('duplicate press sources, polyphony and route changes pair releases with the original port', async () => {
  const { session, output, outputs, connect } = setup()
  const next = new FakePort('other', 'Controller')
  outputs.set(next.id, next)
  await connect()
  session.press('ptr', 39, 3, 100)
  session.press('ptr', 39, 3, 100)
  session.press('kbd', 39, 3, 117)
  session.press('other', 39, 5, 100)
  session.release('ptr')
  assert.equal(output.sent.length, 2)
  session.select('output', next.id)
  await Promise.resolve()
  session.releaseAll()
  assert.deepEqual(output.sent, [[0x92,39,100],[0x94,39,100],[0x82,39,0],[0x84,39,0]])
  assert.deepEqual(next.sent, [])
  session.press('ptr', 39, 1, 1)
  session.releaseAll()
  assert.deepEqual(next.sent, [[0x90,39,1],[0x80,39,0]])
})

test('hot removal clears stale pads, reconnects same ID and never reroutes to another device', async () => {
  const { session, input, output, inputs, outputs, connect, change } = setup()
  await connect()
  await change()
  assert.equal(input.opens, 1)
  input.receive(0x91, 48, 100)
  session.press('ptr', 48, 2, 100)
  input.state = output.state = 'disconnected'
  outputs.set('second', new FakePort('second'))
  await change()
  assert.equal(input.onmidimessage, null)
  assert.equal(session.snapshot().incoming.size + session.snapshot().pressed.size, 0)
  assert.equal(session.snapshot().output.name, '')
  assert.match(session.snapshot().error, /interrupted/)
  const replacement = new FakePort('in')
  inputs.set('in', replacement)
  output.state = 'connected'
  await change()
  replacement.receive(0x90, 48, 1)
  assert.ok(session.snapshot().incoming.has(48))
  assert.equal(session.snapshot().output.name, 'EP-133')
  session.release('ptr')
  assert.equal(output.sent.length, 1)
  assert.equal(output.opens, 2)
})

test('empty, ambiguous, disabled and manually selected routes', async () => {
  const { session, input, inputs, output, outputs, connect, change } = setup()
  inputs.clear()
  outputs.set('second', new FakePort('second'))
  await connect()
  assert.equal(output.opens, 0)
  assert.equal(session.snapshot().phase, 'enabled')
  session.select('input', '')
  session.select('output', output.id)
  inputs.set(input.id, input)
  await change()
  assert.equal(input.opens, 0)
  assert.equal(output.opens, 1)
  session.select('input')
  await change()
  assert.equal(input.opens, 1)
})

test('disconnect invalidates unresolved access and pending port opens', async () => {
  const { session, input, access, connect } = setup()
  const deferred = Promise.withResolvers<Access>()
  const request = session.connect(() => deferred.promise)
  session.disconnect()
  deferred.resolve(access)
  await request
  assert.equal(access.onstatechange, null)
  const open = Promise.withResolvers<MIDIPort>()
  input.open = () => open.promise
  await connect()
  session.disconnect()
  input.connection = 'open'
  open.resolve(input as unknown as MIDIPort)
  await open.promise
  assert.equal(input.connection, 'closed')
  assert.equal(input.onmidimessage, null)
})

test('permission, open and transmission errors are surfaced and never recorded as sends', async () => {
  const { session, input, output, connect } = setup()
  await session.connect(async () => { throw new DOMException('Denied', 'SecurityError') })
  assert.match(session.snapshot().error, /blocked/)
  input.open = async () => { throw new Error('port busy') }
  output.send = () => { throw new Error('lost') }
  await connect()
  await Promise.resolve()
  assert.match(session.snapshot().input.error, /open/)
  session.press('k', 72, 2, 111)
  assert.match(session.snapshot().error, /interrupted/)
  assert.equal(session.snapshot().history.length, 0)
  assert.equal(session.snapshot().pressed.size, 0)
})

test('bounded diagnostics do not lose current note state under clock traffic', async () => {
  const { session, input, connect } = setup()
  await connect()
  input.receive(0x90, 42, 70)
  for (let i = 0; i < 1000; i++) input.receive(0xf8)
  assert.equal(session.snapshot().history.length, historyLimit)
  assert.equal(session.snapshot().lastNote?.note, 42)
  session.clear()
  assert.equal(session.snapshot().history.length, 0)
  assert.ok(session.snapshot().incoming.has(42))
  input.receive(0xb0, 123, 0)
  assert.equal(session.snapshot().incoming.size, 0)
})

test('sequencer and live voices have one owner, timestamped gates are cancelled on panic', async () => {
  const { session, connect, output } = setup()
  const calls: [number[],number?][] = []
  let cleared = 0
  Object.assign(output, {
    clear() { cleared++ },
    send(bytes:number[],time?:number) { calls.push([bytes,time]) },
  })
  await connect()
  const at = performance.now()
  session.press('ptr',45,1,100)
  assert.equal(session.schedule(45,1,90,at+5,30),'busy')
  session.release('ptr')
  assert.equal(session.schedule(45,1,90,at,100),'queued')
  session.press('ptr',45,1,100)
  assert.equal(session.snapshot().pressed.size,0)
  session.schedule(50,1,95,at+40,20)
  session.flush(at,at+42)
  session.clock(at+10)
  assert.deepEqual(calls.slice(2),[[[144,45,90],at],[[144,50,95],at+40],[[248],at+10]])
  const before = cleared
  session.panic()
  assert.equal(cleared,before+1)
  assert.deepEqual(calls.at(-1)?.[0],[128,45,0])
  session.flush(at+500,at+542)
  assert.equal(calls.length,6)
})

test('uncancellable queues get a timestamped safety release and a restart boundary', async () => {
  const {session,connect,output} = setup()
  const calls: [number[], number?][] = []
  Object.assign(output,{send(bytes:number[],at?:number){calls.push([bytes,at])}})
  await connect()
  const start = performance.now()+30
  session.schedule(45,1,100,start,90)
  session.panic()
  assert.deepEqual(calls,[[[144,45,100],start],[[128,45,0],start+1]])
  assert.ok(session.readyAt > start)
  assert.equal(session.schedule(45,1,100,start,90),'busy')
})

// Rehearsal only. The clock, output and one-pass boundary exist in this test.
// No device port, hardware activation or production transfer action.
for(const cancel of [false,true]) test('one-bar performance simulation · '+(cancel?'early stop':'four A7 notes'),async()=>{
  const {session,connect,output}=setup()
  const calls:[number[],number][]=[]
  let now=0
  Object.assign(output,{send(bytes:number[],at:number){calls.push([bytes,at])}})
  await connect()
  let wake:(()=>void)|undefined
  const transport=new Transport({
    step({index,at,duration}) {
      if(index>=16 || index%4) return
      assert.equal(session.schedule(45,1,100,at,duration*.6),'queued')
    },
    pulse(){assert.fail('No MIDI clock')},
    flush(time,limit){assert.ok(session.flush(time,limit))},
    stopped(){session.panic()},
  },{now:()=>now,wake(fn){wake=fn;return ()=>{wake=undefined}}})
  transport.configure(120,50)
  transport.play('notes')
  const stale=wake!
  for(now=10;now<=(cancel?300:2030);now+=10) wake?.()
  transport.stop()
  now=5000
  stale()
  assert.deepEqual(calls,(cancel?[0]:[0,500,1000,1500]).flatMap(t=>[
    [[144,45,100],32+t],[[128,45,0],107+t],
  ]))
  session.disconnect()
})
