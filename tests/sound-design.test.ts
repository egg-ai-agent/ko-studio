import { test } from 'node:test'
import assert from 'node:assert/strict'
import { synthesise, frequency, type Patch } from '../src/samples/synthesis.ts'
import { readWave } from '../src/samples/wave.ts'
import { driveCurve } from '../src/audio/instruments.ts'
import { dryTone } from '../src/sequencer/instrument.ts'
import { initial, validate } from '../src/sequencer/library.ts'
import { makeKit, validateKit } from '../src/sequencer/kits.ts'
import { pack, unpack } from '../src/sequencer/bundle.ts'

test('bounded kick and bass synthesis produces deterministic, tuned, faded WAVs',()=>{
  const patch:Patch={voice:'Bass',length:1000,root:33,character:0}
  assert.equal(frequency(33),55)
  const sample=synthesise(patch)
  assert.deepEqual(sample,synthesise(patch))
  const pure=readWave(sample).channels[0]
  assert.equal(pure.length,48000)
  assert.equal(pure.filter((x,i)=>i && x>0 && pure[i-1]<=0).length,55)
  for(const voice of ['Kick','Bass'] as const) {
    const pcm=readWave(synthesise({...patch,voice,character:100})).channels[0]
    assert.equal(pcm[0],0)
    assert.equal(pcm.at(-1),0)
    assert.ok(pcm.every(s=>Math.abs(s)<.81))
    assert.notDeepEqual(pcm,pure)
  }
  assert.throws(()=>synthesise({...patch,length:Infinity}))
  assert.throws(()=>synthesise({...patch,root:23}))
})

test('filter settings are optional for previous projects, strict, and portable with kits',async()=>{
  const doc=initial()
  const i=doc.pattern.tracks[0].instrument
  assert.equal(validate(doc).pattern.tracks[0].instrument.tone,undefined)
  i.tone={...dryTone,filter:'highpass',cutoff:530,drive:8}
  const kit=makeKit(doc,'Filtered')
  const {content}=await unpack(await pack({kind:'kit',value:kit}))
  assert.deepEqual(content.value,kit)
  for (const bad of [{cutoff:0},{resonance:13},{drive:25},{filter:'shelf'},{bypass:1},{extra:0}]) {
    Object.assign(kit.slots[0].instrument,{tone:{...i.tone,...bad}})
    assert.throws(()=>validateKit(kit))
  }
  validate(doc)
})

test('drive is bounded, symmetric, monotonic and reuses its curves',()=>{
  for(const db of [1,12,24]) {
    const curve=driveCurve(db)
    assert.equal(curve,driveCurve(db))
    assert.equal(curve[512],0)
    assert.equal(curve[0],-1)
    assert.equal(curve[1024],1)
    assert.ok(curve.every((v,i)=>v===-curve[1024-i] && (!i || curve[i-1]<=v)))
  }
  assert.throws(()=>driveCurve(25))
})

test('hat and tuned percussion have deterministic timbre, decay and click-free bounded edges',()=>{
  for(const voice of ['Hi-hat','Perc'] as const) {
    const patch={voice,root:33,length:180,character:80}
    const wav=synthesise(patch)
    assert.deepEqual(wav,synthesise(patch))
    assert.notDeepEqual(wav,synthesise({...patch,character:0}))
    assert.notDeepEqual(wav,synthesise({...patch,root:45}))
    const c=readWave(wav).channels[0]
    assert.equal(c.length,8640)
    assert.equal(c[0],0)
    assert.equal(c.at(-1),0)
    assert.ok(c.some(v=>v>.12))
    assert.ok(c.every(v=>Math.abs(v)<1))
    const power=(x:Float32Array)=>x.reduce((a,b)=>a+b*b,0)
    assert.ok(power(c.slice(0,1000))>100*power(c.slice(-1000)))
  }
})
