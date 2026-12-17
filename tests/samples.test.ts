import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readWave, writeWave } from '../src/samples/wave.ts'
import { normalise, offsetMs, original, render, trim, validateEdit } from '../src/samples/edit.ts'
import { example, examples } from '../src/samples/examples.ts'

const stereo = {
  rate:44100,
  channels:[new Float32Array([1,.5,.5,.5,.5,.5,-1]),new Float32Array([0,-.25,-.25,-.25,-.25,-.25,0])],
}

test('trim uses a half-open frame range, independent linear fades and immutable source',()=>{
  const edit = {...original(stereo),start:1,end:6,fadeIn:1,fadeOut:2}
  const result = render(stereo,edit)
  assert.deepEqual([...result.channels[0]],[0,.5,.5,.25,0])
  assert.deepEqual([...result.channels[1]],[-0,-.25,-.25,-.125,-0])
  assert.equal(result.peak,.5)
  assert.equal(stereo.channels[0][1],.5)
  assert.equal(render(stereo,original(stereo)).peak,1)
  assert.equal(render(stereo,trim(edit,2,3)).peak,.5)
})

test('normalisation uses post-fade peak across both channels and preserves stereo balance',()=>{
  const edit = {...original(stereo),gain:-6,fadeIn:1,fadeOut:1}
  const next = normalise(edit,render(stereo,edit).peak)
  const result = render(stereo,next)
  assert.ok(Math.abs(result.peak-10**(-1/20)) < 1e-6)
  assert.equal(result.channels[0][1],-2*result.channels[1][1])
  assert.throws(()=>normalise(edit,0),/silent/)
  assert.throws(()=>normalise(edit,1e-7),/quiet/)
  assert.throws(()=>writeWave(render(stereo,{...original(stereo),gain:6})),/gain/)
})

test('rejects invalid trim, fade and gain even when loaded from storage',()=>{
  for (const bad of [{start:-1},{end:12},{end:0},{start:.1},{fadeIn:5,fadeOut:2},{fadeOut:-1},{gain:NaN},{gain:61}])
    assert.throws(()=>validateEdit(stereo,{...original(stereo),...bad}),/Invalid/)
})

test('16-bit interleaved export preserves frame rate, channel order and signed rails',()=>{
  const file = writeWave(stereo)
  const view = new DataView(file)
  assert.equal(file.byteLength,44+7*4)
  assert.equal(view.getUint32(24,true),44100)
  assert.equal(view.getInt16(44,true),32767)
  assert.equal(view.getInt16(50,true),-8192)
  const decoded = readWave(file)
  assert.deepEqual(decoded.channels[1],stereo.channels[1])
  assert.equal(decoded.channels[0][6],-1)
  assert.deepEqual(writeWave(decoded),file)
})

function fixture(format:number,bits:number,bytes:number[]) {
  const file = new ArrayBuffer(54+bytes.length+(bytes.length & 1))
  const u8 = new Uint8Array(file), view = new DataView(file)
  const tag = (at:number,s:string) => u8.set(new TextEncoder().encode(s),at)
  tag(0,'RIFF')
  view.setUint32(4,file.byteLength-8,true)
  tag(8,'WAVEJUNK')
  u8[16]=1 // odd chunk, one byte of data and a pad
  tag(22,'fmt ')
  u8[26]=16
  u8[30]=format
  u8[32]=1
  view.setUint32(34,48000,true)
  view.setUint32(38,48000*bits/8,true)
  u8[42]=bits/8
  u8[44]=bits
  tag(46,'data')
  view.setUint32(50,bytes.length,true)
  u8.set(bytes,54)
  return file
}

test('independent WAV fixtures decode odd metadata, unsigned 8, signed 24/32 and float32',()=>{
  assert.deepEqual([...readWave(fixture(1,8,[0,128,192])).channels[0]],[-1,0,.5])
  assert.deepEqual([...readWave(fixture(1,24,[0,0,128,0,0,64])).channels[0]],[-1,.5])
  assert.deepEqual([...readWave(fixture(1,32,[0,0,0,192])).channels[0]],[-.5])
  assert.deepEqual([...readWave(fixture(3,32,[0,0,0,63])).channels[0]],[.5])
})

test('rejects truncated, unsupported, invalid or overlong audio before audition',()=>{
  assert.throws(()=>readWave(new ArrayBuffer(8)),/WAV/)
  assert.throws(()=>readWave(writeWave(stereo).slice(0,-1)),/Incomplete/)
  assert.throws(()=>readWave(fixture(1,24,[0,0])),/alignment/)
  assert.throws(()=>readWave(fixture(3,32,[255,255,255,255])),/float/)
  assert.throws(()=>readWave(fixture(6,8,[0,0])),/PCM/)
  assert.throws(()=>readWave(writeWave({rate:8000,channels:[new Float32Array(120001)]})),/15 seconds/)
})

test('listening examples have headroom, stereo fixture has a signed 720-frame offset',()=>{
  for (const name of examples) {
    const sound = readWave(example(name))
    const {peak} = render(sound,original(sound))
    assert.ok(peak > .15 && peak < 1)
  }
  const sound = readWave(example('Delay test'))
  const [left,right] = sound.channels.map(c=>c.findIndex(v=>v!==0))
  assert.equal(right-left,720)
  assert.equal(offsetMs(sound.rate,left,right),15)
  assert.equal(offsetMs(sound.rate,right,left),-15)
})
