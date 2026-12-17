import {test} from 'node:test'
import assert from 'node:assert/strict'
import { archiveFixture, projectFixture } from './archive-fixture.ts'
import { directory, members } from '../src/device/archive.ts'
import { inspectBackup, ReadSession, type Query } from '../src/device/reads.ts'
import { gridIssues, inspectProject, comparePattern, velocityTrial } from '../src/device/project.ts'
import { initial } from '../src/sequencer/library.ts'
import { readWave } from '../src/samples/wave.ts'

test('bounded ZIP inventory and deflated project and WAV reads stay offline',async()=>{
  const backup=await inspectBackup(new Blob([archiveFixture()]))
  assert.equal(backup.version,'2.5.1')
  assert.equal(backup.samples.get(17)?.name,'Generated')
  const file=await backup.session.request({kind:'sample',slot:17})
  assert.equal(readWave(file.buffer as ArrayBuffer).rate,48000)
  const tar=await backup.session.request({kind:'project',slot:1})
  const project=inspectProject(tar)
  assert.equal(project.bpm,126)
  assert.equal(project.assignments.get(45)?.slot,17)
  assert.deepEqual(project.song,[1,1])
  assert.equal(project.scenes[0].meter,'4/4')
  assert.equal(project.patterns[0].notes[0].note,45)
  assert.equal(project.patterns[0].other,1)
  assert.deepEqual(project.unknown,['opaque'])
  backup.session.close()
  await assert.rejects(backup.session.request({kind:'metadata'}),/closed/)
})

test('offline trial preserves all other bytes and can round trip unchanged',()=>{
  const tar=projectFixture()
  const edited=velocityTrial(tar,'A',1,[100])
  assert.equal(inspectProject(tar).patterns[0].notes[0].velocity,96)
  assert.equal(edited.filter((v,i)=>v!==tar[i]).length,1)
  assert.deepEqual(velocityTrial(edited,'A',1,[96]),new Uint8Array(tar))
  assert.throws(()=>velocityTrial(tar,'A',1,[128]))
  assert.throws(()=>velocityTrial(tar,'A',1,[]))
  const p=initial().pattern
  p.tracks[0].steps[0]!.probability=90
  const result=inspectProject(tar)
  const diff=comparePattern(p,result,result.patterns[0])
  assert.equal(diff.removed,1)
  assert.equal(diff.added,9)
  assert.ok(diff.reasons.some(s=>s.startsWith('Chance')))
  assert.ok(diff.reasons.some(s=>s.startsWith('Automation')))
})

test('reverse grid preflight catches timing, pitch and pad collisions without changing the archive',()=>{
  const p=inspectProject(projectFixture()), row=p.patterns[0]
  const note=row.notes[0]
  assert.deepEqual(gridIssues(p,row),['Automation or unknown records','Gate length needs rounding or clipping'])
  row.notes.push({...note,pitch:65,tick:1})
  const issues=gridIssues(p,row)
  assert.ok(issues.includes('Off-grid or out-of-loop timing'))
  assert.ok(issues.includes('Multiple hits in one step'))
  assert.ok(issues.includes('Per-hit pitch'))
  assert.equal(comparePattern(initial().pattern,p,row).removals.length,2)
  assert.equal(row.notes[0].velocity,96)
})

test('reject unsafe paths, duplicate entries, short archives, CRC changes and malformed TARs',async()=>{
  await assert.rejects(directory(new Blob([archiveFixture('../bad')])),/archive name/)
  await assert.rejects(directory(new Blob([archiveFixture('meta.json')])),/duplicate/)
  const empty=archiveFixture().subarray(0,70)
  await assert.rejects(directory(new Blob([empty])),/ZIP/)
  const bytes=archiveFixture()
  bytes[45]^=1
  await assert.rejects(inspectBackup(new Blob([bytes])),/checksum/)
  const tar=projectFixture()
  tar[7]^=1
  assert.throws(()=>members(tar),/checksum/)
  assert.throws(()=>members(tar.subarray(1)),/block size/)
})

test('request allowlist, correlation, size, cancellation, exclusivity and timeout fail closed',async()=>{
  const q={kind:'metadata'} as const
  const reader=new ReadSession(async(_,id)=>({id:id+1,bytes:new Uint8Array()}))
  await assert.rejects(reader.request({kind:'delete'} as unknown as Query),/Invalid/)
  await assert.rejects(reader.request({kind:'sample',slot:1000}),/Invalid/)
  await assert.rejects(reader.request(q),/Mismatched/)
  await assert.rejects(reader.request(q),/closed/)
  const large=new ReadSession(async(_,id)=>({id,bytes:new Uint8Array(65537)}))
  await assert.rejects(large.request(q),/oversized/)
  const stuck=new ReadSession(()=>new Promise(()=>{}))
  const pending=stuck.request(q,20)
  await assert.rejects(stuck.request(q),/busy/)
  await assert.rejects(pending,/timed out/)
  const cancel=new ReadSession(()=>new Promise(()=>{}))
  const read=cancel.request(q)
  cancel.close()
  await assert.rejects(read,/closed/)
})
