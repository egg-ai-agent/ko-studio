import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fileInquiry, fileReply, type Inquiry } from '../src/device/file-wire.ts'
import { readInventory } from '../src/device/inventory.ts'
import { firmware, inventoryFixture } from './inventory-fixture.ts'

test('fixed read-only framing preserves high bits, IDs and big-endian file fields', () => {
  const payload = (q: Inquiry) => fileInquiry(4095, q).slice(9, -1)
  assert.deepEqual(fileInquiry(4095, {kind:'init'}), [240,0,32,118,51,64,127,127,5,0,1,0,0,64,0,0,247])
  assert.deepEqual(payload({kind:'list', node:1000, page:2}), [16,4,0,2,3,104])
  assert.deepEqual(payload({kind:'metadata', node:2000, page:1}), [8,7,2,7,80,0,1])
  assert.deepEqual(payload({kind:'open', node:3000}), [8,3,0,11,56,0,0,0,0,0])
  assert.deepEqual(payload({kind:'page', page:257}), [0,3,1,1,1])
  const frame = Uint8Array.from([240,0,32,118,51,64,32,1,5,0,2,7,80,0,44,247])
  assert.deepEqual([...fileReply(frame,1)], [7,208,0,44])
  assert.throws(() => fileReply(frame,2))
  for (const i of [4,5,6,7,8,9,-1]) assert.throws(() => fileReply(frame.with(i, frame.at(i)! ^ 1),1))
  assert.throws(() => fileReply(new Uint8Array(1025),1))
})

test('encoder cannot read sound content, arbitrary nodes or send modifications', () => {
  for (const request of [
    {kind:'write'}, {kind:'set'}, {kind:'delete'}, {kind:'open',node:17}, {kind:'open',node:3100},
    {kind:'open',node:12000}, {kind:'list',node:3201,page:0}, {kind:'list',node:0,page:128},
    {kind:'metadata',node:3213,page:0}, {kind:'metadata',node:1700,page:0}, {kind:'metadata',node:1,page:16},
    {kind:'page',page:NaN}, {kind:'page',page:0.5}, {kind:'page',page:-1}, {kind:'page',page:16384},
  ]) assert.throws(() => fileInquiry(1, request as Inquiry))
  assert.deepEqual(fileInquiry(1, {kind:'init', flags:1} as Inquiry), fileInquiry(1, {kind:'init'}))
})

type Change = (q: Inquiry, reply: number[], commands: Inquiry[]) => number[]
function scenario(change?: Change) {
  const fake = inventoryFixture()
  const sent: Inquiry[] = []
  const inspect = (device = firmware) => readInventory(device, async q => {
    sent.push(q)
    const value = fake.response(q)
    return Uint8Array.from(change ? change(q, value, sent) : value)
  }, () => {})
  return { ...fake, sent, inspect }
}

test('only verified firmware can open an inventory session', async () => {
  for (const variant of [{os:'2.6.2'}, {software:'2.6.0'}, {sku:'OTHER'}, {mode:'boot'}]) {
    const { inspect, sent } = scenario()
    await assert.rejects(inspect({...firmware,...variant}), /requires/)
    assert.equal(sent.length,0)
  }
})

test('sample capacity, names, assignments and opaque pattern records stay distinct', async () => {
  const { inspect, sent } = scenario()
  const result = await inspect()
  assert.equal(result.capacity,64000000)
  assert.equal(result.free,29000000)
  assert.equal(result.active,1)
  assert.equal(result.sounds.get(257)?.name,'Crème Hat')
  assert.deepEqual(result.sounds.get(17), {slot:17,name:'Synthetic Kick',bytes:64000,channels:1,rate:46875,format:'s16'})
  assert.deepEqual(sent.filter(q=>q.kind==='open').map(q=>q.node), [3000,8000])
  const [one,six] = result.projects
  assert.equal(one.pads.size,48)
  assert.deepEqual(one.pads.get(45), {slot:17,stored:17})
  assert.equal(one.matched,1)
  assert.equal(one.bpm,126)
  assert.equal(one.patterns[0].notes,1)
  assert.deepEqual(one.opaquePatterns,[{label:'A22',bytes:88}])
  assert.equal(six.directoriesOnly,true)
  assert.equal(six.pads.get(45)?.stored,undefined)
  assert.equal(six.assigned,0)
})

test('pad disagreement remains visible even when metadata references an unlisted sound', async () => {
  const { inspect, fields } = scenario()
  fields.set(3201,{sym:555})
  const [one] = (await inspect()).projects
  assert.deepEqual(one.pads.get(45),{slot:555,stored:17})
  assert.equal(one.conflicts,1)
  assert.equal(one.matched,0)
})

test('malformed metadata, invalid capacity and duplicate slots halt the scan before project GET', async () => {
  for (const mode of ['free','duplicate','json','missing','page','rate']) {
    const { inspect, fields, folders, sent } = scenario((q,bytes) => {
      if (mode==='json' && q.kind==='metadata') return [0,0,123,0]
      if (mode==='page' && q.kind==='list') return [0,8]
      return bytes
    })
    if (mode==='duplicate') folders.set(1000,[...folders.get(1000)!,...folders.get(1000)!])
    if (mode==='free') fields.set(1000,{max_capacity:100,free_space_in_bytes:101})
    if (mode==='missing') folders.set(3200,[])
    if (mode==='rate') fields.get(17)!.samplerate=-1
    await assert.rejects(inspect())
    assert.equal(sent.some(q=>q.kind==='open'),false)
  }
})

test('no speculative reads after invalid project headers, interrupted pages or corrupt TAR', async () => {
  for (const mode of ['oversize','wrong-id','extra-header','empty','order','overrun','checksum']) {
    const { inspect, sent } = scenario((q,b) => {
      if (q.kind==='open' && mode==='oversize') b[3]=8
      if (q.kind==='open' && mode==='wrong-id') b[0]=4
      if (q.kind==='open' && mode==='extra-header') b.push(1,2,3)
      if (q.kind==='page') {
        if (mode==='empty') return [0,0]
        if (mode==='order') b[1]++
        if (mode==='overrun' && b.length<326) b.push(0)
        if (mode==='checksum' && q.page===0) b[5]^=1
      }
      return b
    })
    await assert.rejects(inspect())
    assert.equal(sent.filter(q=>q.kind==='open').length,1)
    if (['oversize','wrong-id','extra-header'].includes(mode)) assert.equal(sent.at(-1)?.kind,'open')
    if (['empty','order'].includes(mode)) assert.equal(sent.filter(q=>q.kind==='page').length,1)
  }
})

test('a change of active project or capacity invalidates the whole snapshot', async () => {
  for (const node of [1000,2000]) {
    const fixture = inventoryFixture()
    await assert.rejects(readInventory(firmware,async q=>{
      if(q.kind==='open') Object.assign(fixture.fields.get(node)!, node===1000?{free_space_in_bytes:1}:{active:8000})
      return Uint8Array.from(fixture.response(q))
    },()=>{}), /changed/)
  }
})
