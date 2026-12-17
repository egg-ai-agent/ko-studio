import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { catalogue, family, matches } from '../src/device/catalogue.ts'
import { prepareCopy } from '../src/device/local-copy.ts'
import { inspectProject, patternLayout, comparePattern } from '../src/device/project.ts'
import { inspectBackup } from '../src/device/reads.ts'
import { localGate } from '../src/sequencer/pattern.ts'
import { validate } from '../src/sequencer/library.ts'
import { pack, unpack } from '../src/sequencer/bundle.ts'
import { archiveFixture, projectFixture } from './archive-fixture.ts'

test('A22 and B04 size hypotheses stay separate from notes, malformed counts stay opaque',()=>{
  const tar=projectFixture('recent')
  const p=inspectProject(tar)
  const a=p.entries.get('patterns/a22')!
  assert.deepEqual(patternLayout(a.bytes),{marker:1,second:1,word:12,stride:7})
  // Synthetic filler after the six retained prefix bytes.
  const pair=inspectProject(projectFixture('prefixes'))
  assert.equal(pair.patterns.length,0)
  assert.deepEqual(pair.opaquePatterns,[{label:'A22',bytes:88},{label:'B04',bytes:32}])
  assert.deepEqual(pair.scenes.at(-1),{number:6,patterns:[22,4,6,6],meter:'4/4'})
  const b=pair.entries.get('patterns/b04')!.bytes
  assert.deepEqual(patternLayout(b),{marker:1,second:1,word:4,stride:7})
  assert.equal(patternLayout(b.subarray(1,4)),undefined)
  assert.equal(patternLayout(b.subarray(0,31))?.stride,undefined)
  assert.deepEqual(tar.subarray(a.offset,a.offset+88),a.bytes)
  assert.equal(p.patterns.length,1)
  tar[p.entries.get('patterns/a01')!.offset+3]=1
  assert.equal(inspectProject(tar).patterns.length,0)
})

test('browse by name-based family, validated format and known assignments',async()=>{
  const b=await inspectBackup(new Blob([archiveFixture()]))
  const index=await catalogue(b)
  assert.equal(family('909_hh-closed'),'Hi-hat')
  assert.equal(family('os_001'),'Other')
  assert.deepEqual(index.uses.get(17),[{project:1,pad:'A7'}])
  assert.equal(matches(index,17,1,'Mono · PCM16 · 48000 Hz','here'),true)
  assert.equal(matches(index,17,2,'','here'),false)
  assert.equal(matches(index,17,1,'','unused'),false)
  assert.equal(matches(index,18,1,'','unused'),true)
  assert.equal(matches(index,17,1,'Stereo','used'),false)
})

test('local gates follow straight beat time through swing, project validation and portable round trip',async()=>{
  const b=await inspectBackup(new Blob([archiveFixture('opaque','notes')]))
  const p=inspectProject(await b.session.request({kind:'project',slot:1}))
  const pattern=p.patterns[0]
  pattern.notes[0].duration=40
  const {doc,files}=await prepareCopy(b,p,{pattern,keepTicks:true},'Test gates')
  const cell=doc.pattern.tracks[0].steps[0]!
  assert.equal(localGate(cell,150,120),200)
  assert.equal(localGate({...cell,ticks:undefined},150,120),142.5)
  assert.equal(comparePattern(doc.pattern,p,pattern).added,0)
  const bundle=await pack({kind:'project',value:doc},async ref=>files.get(ref.asset)!)
  assert.deepEqual((await unpack(bundle)).content.value,doc)
  for(const value of [0,-1,1.5,65536]) {
    cell.ticks=value
    assert.throws(()=>validate(doc),/Invalid step/)
  }
})

// Expected values are an independent TAR + struct cross-check, see docs/native.md.
if(process.env.KO_NATIVE_ARCHIVE) test('public EP-133 capture · two reference patterns survive local projection with identical note fields',async()=>{
  const bytes=readFileSync(process.env.KO_NATIVE_ARCHIVE!)
  assert.equal(createHash('sha256').update(bytes).digest('hex'),'b3dbd112e70184d87f876d0c0af3aa4c14c6e9d2b5c3daf88ddd3a79a453edb4')
  const b=await inspectBackup(new Blob([bytes]))
  const tar=await b.session.request({kind:'project',slot:1}), copy=tar.slice()
  const p=inspectProject(tar)
  assert.equal(b.version,'2.0.5')
  assert.equal(p.bpm,120)
  assert.equal(p.patterns.length,12)
  assert.deepEqual(p.scenes.map(s=>s.patterns),[[1,1,1,1],[2,2,2,2],[3,3,3,3]])
  for(const [group,note,slot,gates,flags] of [['A',36,700,[24,29,32,29],[0,8,16,0]],['B',48,701,[29,40],[0,0]]] as const) {
    const pattern=p.patterns.find(n=>n.number===1&&n.group===group)!
    assert.equal(pattern.bars,gates.length/2)
    assert.equal(p.assignments.get(note)?.slot,slot)
    assert.deepEqual(pattern.notes.map(n=>[n.tick,n.note,n.pitch,n.velocity,n.duration,n.flag]),
      gates.map((gate,i)=>[i*192,note,60,100,gate,flags[i]]))
    const {doc}=await prepareCopy(b,p,{pattern,keepTicks:true},group+'01')
    const diff=comparePattern(doc.pattern,p,pattern)
    assert.equal(diff.added+diff.removed,0)
    assert.deepEqual(doc.pattern.tracks[0].steps.flatMap((h,i)=>h?[[i+1,h.velocity,h.ticks]]:[]),
      gates.map((v,i)=>[1+i*8,100,v]))
  }
  assert.deepEqual(tar,copy)
})
