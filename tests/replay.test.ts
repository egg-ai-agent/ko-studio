import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Replay } from './replay.ts'
import { greeting, identity, metadata } from './identity-fixture.ts'

for(const fault of ['disconnect','timeout','cancel','stale','malformed','status','oversize']) {
  test('lab releases pending request and never retries after '+fault,async t=>{
    t.mock.timers.enable({apis:['setTimeout']})
    const session=new Replay(), cancel=new AbortController()
    const waiting=Promise.withResolvers<void>(), delayed=Promise.withResolvers<number[]>()
    const response=[240,0,32,118,51,64,63,126,5,0,0,0,0,0,2,0,247]
    const run=session.run(async packet=>{
      if(packet[1]===126)return identity
      if(packet[8]===1)return [...greeting(metadata.replaceAll('3.7.9','2.6.1'),4093)]
      waiting.resolve()
      return delayed.promise
    },cancel.signal)
    await waiting.promise
    assert.equal(session.pending?.request.kind,'init')
    assert.equal(session.pending?.id,4094)
    if(fault==='timeout') t.mock.timers.tick(3500)
    if(fault==='disconnect') session.disconnect()
    if(fault==='cancel') cancel.abort()
    if(fault==='stale') delayed.resolve(response.with(7,125))
    if(fault==='status') delayed.resolve(response.with(9,2))
    if(fault==='malformed') delayed.resolve(response.slice(0,-1))
    if(fault==='oversize') delayed.resolve(Array(1025).fill(0))
    await assert.rejects(run,/disconnect|timeout|abort|declined|Invalid reply/i)
    delayed.resolve(response)
    t.mock.timers.tick(60000)
    await Promise.resolve()
    assert.equal(session.closed,true)
    assert.equal(session.pending,undefined)
    assert.deepEqual(session.trace.map(r=>r.accepted),[true,true,false])
    await assert.rejects(session.run(async()=>null,cancel.signal),/already used/)
  })
}
