import { test } from 'node:test'
import assert from 'node:assert/strict'
import { describe, decodeRevision } from '../src/samples/assets.ts'
import { example } from '../src/samples/examples.ts'
import { original } from '../src/samples/edit.ts'
import { readWave } from '../src/samples/wave.ts'
import { initial, validate } from '../src/sequencer/library.ts'
import { assign, applyKit, makeKit, updateLinked, validateKit } from '../src/sequencer/kits.ts'
import { pack, unpack } from '../src/sequencer/bundle.ts'
import { route, seeded } from '../src/sequencer/instrument.ts'
import { victims } from '../src/audio/instruments.ts'
import { checkRender, score } from '../src/audio/bounce.ts'
import { activeTracks, hit } from '../src/sequencer/pattern.ts'

const file=example('House kick')
const edit=original(readWave(file))
const ref=await describe('Original',file,edit)
const variant=await describe('Short',file,{...edit,end:7000},ref.soundId)

test('format 1 migration preserves notes, preferences and routing without modifying the input',()=>{
  const {pattern,prefs}=initial()
  const legacy={version:1,prefs,pattern:{...pattern,id:undefined,tracks:pattern.tracks.map(t=>({...t,instrument:undefined,id:undefined}))}}
  const input=JSON.parse(JSON.stringify(legacy))
  const doc=validate(input)
  assert.equal(input.version,1)
  assert.equal(doc.version,2)
  assert.deepEqual(doc.pattern.tracks[0].steps,pattern.tracks[0].steps)
  assert.deepEqual(doc.prefs,prefs)
  assert.equal(route(doc.pattern.tracks[0].instrument,true),'midi')
  assert.equal(route(doc.pattern.tracks[0].instrument,false),'preview')
  assert.deepEqual(validate(structuredClone(doc)),doc)
  assert.throws(()=>validate({...input,id:doc.id}))
  doc.pattern.tracks[0].instrument.source='sample'
  assert.throws(()=>validate(doc))
})

test('linked updates leave pinned pads and notes intact and check source and edit hashes',async()=>{
  const doc=initial()
  assign(doc,39,ref,true)
  assign(doc,40,ref,false)
  assign(doc,83,ref,true)
  updateLinked(doc,variant)
  assert.equal(doc.pattern.tracks[0].instrument.clip?.revision,variant.revision)
  assert.equal(doc.pattern.tracks[1].instrument.clip?.revision,ref.revision)
  assert.equal(doc.pattern.tracks.at(-1)?.instrument.clip?.revision,variant.revision)
  assert.equal(doc.pattern.tracks[0].steps[0]?.velocity,110)
  assert.notEqual(ref.revision,variant.revision)
  assert.equal(ref.asset,variant.asset)
  await assert.rejects(decodeRevision({...ref,edit:variant.edit},file),/integrity/)
  await assert.rejects(decodeRevision(ref,example('Handclap')),/integrity/)
})

test('48-slot kit is independent of pattern events, validates mix ranges and applies by note',()=>{
  const doc=initial()
  for(let note=36;note<84;note++)assign(doc,note,ref,false)
  const kit=makeKit(doc,'All pads')
  assert.equal(kit.slots.length,48)
  assert.ok(!('steps' in kit.slots[0]))
  const target=initial()
  target.pattern.tracks.reverse()
  const before=structuredClone(target.pattern.tracks[5].steps)
  applyKit(target,kit)
  validate(target)
  assert.deepEqual(target.pattern.tracks[5].steps,before)
  assert.equal(target.pattern.tracks[5].instrument.clip?.name,'Original')
  kit.slots[1].instrument.pan=101
  assert.throws(()=>validateKit(kit))
  kit.slots[1].instrument.pan=0
  kit.slots[1].note=kit.slots[0].note
  assert.throws(()=>validateKit(kit))
})

test('portable projects and kits include one copy of each asset and reject malformed or missing bytes',async()=>{
  const doc=initial()
  assign(doc,39,ref,true)
  assign(doc,40,variant,false)
  const payload=await pack({kind:'project',value:doc},async()=>file)
  const {content,files}=await unpack(payload)
  assert.equal(files.size,1)
  assert.deepEqual(content.value,doc)
  const kit=makeKit(doc,'Test')
  const bundle=await pack({kind:'kit',value:kit},async()=>file)
  assert.deepEqual((await unpack(bundle)).content.value,kit)
  await assert.rejects(unpack(bundle.slice(0,-1)),/Missing/)
  await assert.rejects(unpack(new Blob([bundle,'x'])),/Unexpected/)
  const bad=new Uint8Array(await payload.arrayBuffer())
  bad[bad.length-1]^=1
  await assert.rejects(unpack(new Blob([bad])),/integrity/)
  await assert.rejects(pack({kind:'project',value:doc},async()=>{throw Error('Missing audio')}),/Missing/)
})

test('voice policy chokes live peers, ignores expired and future hits and steals oldest at capacity',()=>{
  const pool=[{start:2,end:5,group:3},{start:1,end:4,group:2},{start:0,end:2,group:2},{start:8,end:9,group:2}]
  assert.deepEqual(victims(pool,2,2),[pool[1]])
  assert.deepEqual(victims(pool,3,0,2),[pool[1]])
  assert.deepEqual(victims(pool,3,3,2),[pool[0]])
  assert.deepEqual(victims(pool,6,2),[])
})

test('offline timing follows swing, seeded playback, solo/mute and fails closed for MIDI',()=>{
  const doc=initial(),p=doc.pattern
  p.bpm=120
  p.swing=60
  p.tracks[0].steps[1]={...hit(),probability:51}
  const events=score(doc)
  assert.equal(events[1].at,.15)
  assert.equal(events[1].duration,.1)
  for(const [index,e] of events.entries()) assert.deepEqual(e.hits,activeTracks(p,index,seeded(doc.seed,index)))
  assert.deepEqual(events,score(doc))
  assert.throws(()=>checkRender(p,true),/MIDI/)
  p.tracks[0].solo=true
  assign(doc,39,ref,false)
  assert.equal(checkRender(p,true).length,1)
  p.tracks[0].instrument.source='midi'
  assert.throws(()=>checkRender(p,false),/Kick/)
  p.tracks[0].mute=true
  assert.throws(()=>checkRender(p,true),/No unmuted/)
})
