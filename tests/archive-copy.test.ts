import { test } from 'node:test'
import assert from 'node:assert/strict'
import { archiveFixture, projectFixture } from './archive-fixture.ts'
import { inspectBackup } from '../src/device/reads.ts'
import { comparePattern, inspectProject } from '../src/device/project.ts'
import { planCopy, prepareCopy, readSource } from '../src/device/local-copy.ts'
import { makeKit } from '../src/sequencer/kits.ts'
import { pack, unpack } from '../src/sequencer/bundle.ts'
import { decodeRevision } from '../src/samples/assets.ts'

async function fixture() {
  const backup=await inspectBackup(new Blob([archiveFixture('opaque','notes')]))
  const project=inspectProject(await backup.session.request({kind:'project',slot:1}))
  const pattern=project.patterns[0]
  return {backup,project,pattern}
}

test('checksummed folder-only TARs are distinct from damaged and unrecognised files',()=>{
  const folders=projectFixture('folders')
  assert.ok(inspectProject(folders).directoriesOnly)
  assert.equal(inspectProject(folders).assignments.size,0)
  assert.throws(()=>inspectProject(Buffer.alloc(1024)),/No project/)
  assert.throws(()=>inspectProject(folders.subarray(0,1024)),/No project/)
  folders[70]^=2
  assert.throws(()=>inspectProject(folders),/checksum/)
  assert.ok(!inspectProject(projectFixture()).directoriesOnly)
})

test('an archive kit reuses a WAV across groups, has no steps and round trips as a portable local kit',async()=>{
  const {backup,project}=await fixture()
  project.assignments.set(67,{...project.assignments.get(45)!})
  assert.equal(planCopy(backup,project,{group:'A'}).rows.length,1)
  const plan=planCopy(backup,project,{group:'All'})
  assert.equal(plan.rows.length,2)
  assert.equal(plan.slots,1)
  const source=await readSource(backup,17)
  assert.equal(plan.bytes,source.file.byteLength)
  assert.ok(source.peaks.some(v=>v>.05))
  const {doc,files}=await prepareCopy(backup,project,{group:'All'},'Both')
  const [a,b]=doc.pattern.tracks
  assert.equal(a.instrument.source,'sample')
  assert.equal(a.instrument.clip?.asset,b.instrument.clip?.asset)
  assert.notEqual(a.instrument.id,b.instrument.id)
  assert.equal(files.size,1)
  assert.ok(doc.pattern.tracks.every(row=>!row.steps.some(Boolean)))
  assert.deepEqual((await decodeRevision(a.instrument.clip!,source.file)).sound,source.sound)
  const kit=makeKit(doc,'Kit')
  const bundle=await pack({kind:'kit',value:kit},async r=>files.get(r.asset)!)
  assert.deepEqual((await unpack(bundle)).content.value,kit)
})

test('one group copies pad identity, tempo, velocities and note positions with reviewed gate rounding',async()=>{
  const {backup,project,pattern}=await fixture()
  const plan=planCopy(backup,project,{pattern})
  assert.deepEqual(plan.changes,[{note:45,tick:0,from:20,to:83}])
  await assert.rejects(prepareCopy(backup,project,{pattern},'Studio'),/gate/)
  const {doc}=await prepareCopy(backup,project,{pattern},'Studio',true)
  const row=doc.pattern.tracks[0]
  assert.equal(doc.pattern.bpm,126)
  assert.equal(doc.pattern.swing,50)
  assert.equal(row.note,45)
  assert.ok(row.instrument.gated)
  assert.equal(row.instrument.source,'sample')
  assert.deepEqual(row.steps[0],{velocity:96,probability:100,duration:83})
  assert.deepEqual(row.steps[2],{velocity:72,probability:100,duration:50})
  assert.equal(row.steps.filter(Boolean).length,2)
  assert.equal(comparePattern(doc.pattern,project,pattern).added,0)
  assert.equal(comparePattern(doc.pattern,project,pattern).removed,0)
  assert.equal(pattern.notes[0].duration,20)
})

test('missing, out-of-grid and ambiguous data cannot silently become a different beat',async()=>{
  const {backup,project,pattern}=await fixture()
  const prepare=()=>prepareCopy(backup,project,{pattern},'Test',true)
  const note=pattern.notes[0]
  for(const patch of [{velocity:0},{duration:0},{pitch:70},{tick:2},{tick:48},{tick:384}]) {
    pattern.notes[0]={...note,...patch}
    await assert.rejects(prepare)
  }
  pattern.notes[0]=note
  pattern.other=1
  await assert.rejects(prepare,/Automation/)
  pattern.other=0
  project.scenes[0].meter='6/8'
  await assert.rejects(prepare,/4\/4/)
  project.scenes[0].meter='4/4'
  backup.samples.delete(17)
  await assert.rejects(prepare,/Missing WAV/)
  await assert.rejects(prepareCopy(backup,project,{group:'D'},'Missing'),/No assigned/)
  assert.ok(!backup.session.isClosed)
})

test('corrupt audio fails before returning a staged project, with cancellation closing subsequent reads',async()=>{
  const {backup,project}=await fixture()
  const entry=backup.samples.get(17)!
  entry.key='opaque'
  await assert.rejects(prepareCopy(backup,project,{group:'A'},'Invalid'),/Slot 17/)
  backup.session.close()
  await assert.rejects(readSource(backup,17),/closed/)
})
