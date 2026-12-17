import {test} from 'node:test'
import assert from 'node:assert/strict'
import { initial, parseJson, validate, type Project } from '../src/sequencer/library.ts'
import {activeTracks, extend, hit, presets, record} from '../src/sequencer/pattern.ts'

test('the six original recipes validate and Classic house matches the Week 1 grid',()=>{
  assert.equal(presets.length,6)
  for(const recipe of presets)validate({...initial(),pattern:recipe.create()})
  const p=initial().pattern
  assert.equal(p.bpm,126)
  assert.deepEqual(p.tracks.slice(0,3).map(t=>t.steps.flatMap((s,i)=>s?[i+1]:[])),
    [[1,5,9,13],[5,13],[3,7,11,15]])
})

test('step probabilities are deterministic with injection. Mute wins over solo',()=>{
  const p=initial().pattern
  p.tracks[0].steps[4]={velocity:56,probability:25,duration:35}
  assert.equal(activeTracks(p,4,()=>.24)[0].velocity,56)
  assert.equal(activeTracks(p,4,()=>.24)[0].duration,35)
  assert.equal(activeTracks(p,4,()=>.25).length,1)
  p.tracks[0].solo=true
  assert.equal(activeTracks(p,4,()=>.25).length,0)
  p.tracks[0].mute=true
  assert.equal(activeTracks(p,4,()=>0).length,0)
  p.tracks[1].solo=true
  assert.equal(activeTracks(p,4)[0].track.name,'Clap')
})

test('new bars are independent, recorded pad attacks retain velocity across all 48 assignments',()=>{
  const p=initial().pattern
  extend(p,4)
  p.tracks[0].steps[16]=hit(20)
  assert.equal(p.tracks[0].steps[0]?.velocity,110)
  extend(p,1)
  extend(p,2)
  assert.equal(p.tracks[0].steps[16]?.velocity,20)
  for(let note=36;note<84;note++)record(p,31,note,78)
  assert.equal(p.tracks.length,48)
  assert.ok(p.tracks.every(t=>t.steps[31]?.velocity===78))
  validate({...initial(),pattern:p})
})

test('versioned JSON round trips, rejects incompatible, corrupt, duplicate and unsafe records',()=>{
  const doc=initial()
  assert.deepEqual(parseJson(JSON.stringify(doc)),doc)
  for (const text of ['{}','{"version":2}', 'null','not json',' '.repeat(512001)])assert.throws(()=>parseJson(text))
  const edits:((d:Project)=>void)[]=[
    d=>{d.pattern.tracks[0].note=1}, d=>{d.pattern.tracks[1].note=39}, d=>{d.pattern.bpm=Infinity},
    d=>{d.pattern.tracks[0].steps=[]}, d=>{d.pattern.tracks[0].steps[0]=hit(0)},
    d=>{d.prefs.channel=17}, d=>{d.pattern.tracks[0].steps[0]!.probability=101},
    d=>{Object.assign(d,{commands:[248]})},
  ]
  for (const edit of edits) { const project=initial();edit(project);assert.throws(()=>validate(project)) }
})
