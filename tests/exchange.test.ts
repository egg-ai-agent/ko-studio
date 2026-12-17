import { test } from 'node:test'
import assert from 'node:assert/strict'
import { directory } from '../src/device/archive.ts'
import { manualExchange } from '../src/device/exchange.ts'
import { storeZip } from '../src/device/zip.ts'
import { initial } from '../src/sequencer/library.ts'
import { hit } from '../src/sequencer/pattern.ts'
import { describe } from '../src/samples/assets.ts'
import { original } from '../src/samples/edit.ts'
import { deviceWave } from '../src/samples/device-wave.ts'
import { readWave, waveHeader, writeWave } from '../src/samples/wave.ts'

const tone=(hz:number,rate:number)=>Float32Array.from({length:rate},(_,i)=>.6*Math.sin(2*Math.PI*hz*i/rate))
test('PCM conversion preserves lower sample rates and rejects aliased ultrasonic content',()=>{
  for(const rate of [11025,44100,46875,48000,96000]) {
    const source={rate,channels:[tone(440,rate),tone(800,rate)]}
    const out=deviceWave(source)
    assert.equal(out.rate,Math.min(rate,46875))
    assert.equal(out.frames,out.rate)
    assert.equal(waveHeader(out.wav).bits,16)
    if(rate<=46875) assert.deepEqual(out.wav,writeWave(source))
    for(const [i,c] of readWave(out.wav).channels.entries()) {
      assert.equal(c.filter((v,j)=>v>0 && (!j || c[j-1]<=0)).length,i?800:440)
    }
  }
  const mixed=deviceWave({rate:96000,channels:[tone(1000,96000),tone(32000,96000)]})
  const [low,high]=readWave(mixed.wav).channels
  assert.ok(low.some(x=>x>.59))
  assert.ok(high.slice(64,-64).every(x=>Math.abs(x)<.001))
  assert.throws(()=>deviceWave({rate:44100,channels:[new Float32Array(200)]}),/silent/)
})

test('manual ZIP preserves edited stereo audio, named destinations and referenced rows, with bounded paths',async()=>{
  const doc=initial(),[a,b]=doc.pattern.tracks
  const file=writeWave({rate:48000,channels:[tone(440,48000),tone(880,48000)]})
  const clip=await describe('../evil/kit 🔊\nnew',file,{...original(readWave(file)),start:12000,end:36000,fadeIn:32,gain:-6})
  Object.assign(a.instrument,{source:'sample',clip})
  Object.assign(b.instrument,{source:'sample',clip})
  a.note=36
  b.note=38
  a.steps[0]={...hit(76),ticks:32,probability:50}
  a.steps[63]=hit()
  const before=structuredClone(doc)
  const {file:zip,manifest}=await manualExchange(doc,async()=>file)
  assert.deepEqual(before,doc)
  const archive=await directory(zip)
  const read=(name:string)=>archive.read(name,1048576,new AbortController().signal)
  const text=async(name:string)=>new TextDecoder().decode(await read(name))
  assert.equal(archive.entries.size,5)
  assert.deepEqual(JSON.parse(await text('manifest.json')),manifest)
  assert.match(await text('README.txt'),/A\. +\.\.\/evil\/kit 🔊 new/)
  assert.match(await text('pattern.txt'),/velocity 76 +chance 50% +gate 32 ticks/)
  assert.equal(manifest.rows[0].steps.some(s=>s.step===64),false)
  assert.equal(manifest.samples[0].file,'samples/A-dot_evil-kit-new.wav')
  assert.equal(manifest.samples[1].file,'samples/A-enter_evil-kit-new.wav')
  assert.ok(manifest.warnings.some(s=>s.includes('No WAV included')))
  const sound=readWave((await read(manifest.samples[0].file)).buffer as ArrayBuffer)
  assert.equal(sound.rate,46875)
  assert.equal(sound.channels.length,2)
  assert.equal(sound.channels[0].length,23438)
  assert.ok(sound.channels[1].every(x=>Math.abs(x)<.31))
  assert.ok(sound.channels[0].some(x=>Math.abs(x)>.29))
  assert.throws(()=>storeZip(new Map([['../x.wav',new Uint8Array()]]),1000),/path/)
  assert.throws(()=>storeZip(new Map([['x.wav',new Uint8Array(200)]]),100),/exceeds/)
})

test('missing, tampered and clipping sources never produce a partial exchange',async()=>{
  const doc=initial()
  await assert.rejects(manualExchange(doc),/Assign a local sample/)
  const source={rate:44100,channels:[tone(440,44100)]}
  const file=writeWave(source)
  Object.assign(doc.pattern.tracks[0].instrument,{source:'sample',clip:await describe('Test',file,{...original(source),gain:12})})
  await assert.rejects(manualExchange(doc,async()=>{throw Error('Missing asset')}),/Missing asset/)
  await assert.rejects(manualExchange(doc,async()=>new ArrayBuffer(0)),/integrity/)
  await assert.rejects(manualExchange(doc,async()=>file),/gain/)
})
