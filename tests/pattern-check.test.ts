import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync, unlinkSync, rmdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { archiveFixture } from './archive-fixture.ts'

function run(bytes:Buffer) {
  const folder=mkdtempSync(join(tmpdir(),'ko-pattern-check-'))
  const path=join(folder,'local.ppak')
  writeFileSync(path,bytes,{flag:'wx',mode:0o600})
  try {
    const result=spawnSync(process.execPath,['scripts/check-patterns.mjs',path],{encoding:'utf8'})
    assert.deepEqual(readFileSync(path),bytes)
    assert.doesNotMatch(result.stdout+result.stderr,/local\.ppak|Generated|private-sentinel|preserve me/)
    return result
  } finally {unlinkSync(path);rmdirSync(folder)}
}

test('offline evidence check reports the two shapes and scene without claiming note decoding',()=>{
  const bytes=archiveFixture('private-sentinel','prefixes')
  const result=run(bytes)
  assert.equal(result.status,0,result.stderr)
  const {project,sha256}=JSON.parse(result.stdout)
  assert.equal(sha256,createHash('sha256').update(bytes).digest('hex'))
  assert.deepEqual(project.scene6,[22,4,6,6])
  assert.deepEqual(project.targets,[
    {label:'A22',referencedBy:[6],status:'size and prefix match',bytes:88,marker:1,secondByte:1,wordAt2:12,possibleStride:7,decoded:false},
    {label:'B04',referencedBy:[6],status:'size and prefix match',bytes:32,marker:1,secondByte:1,wordAt2:4,possibleStride:7,decoded:false},
  ])
})

test('offline evidence check distinguishes a missing target from a damaged archive',()=>{
  const bytes=archiveFixture('private-sentinel','recent')
  const partial=run(bytes)
  assert.equal(partial.status,2)
  assert.equal(JSON.parse(partial.stdout).project.targets[1].status,'missing')
  const broken=run(bytes.subarray(0,bytes.length-8))
  assert.equal(broken.status,1)
  assert.equal(broken.stdout,'')
})
