import { test } from 'node:test'
import assert from 'node:assert/strict'
import { inventoryFixture } from './inventory-fixture.ts'
import type { Inquiry } from '../src/device/file-wire.ts'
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

for(const fault of ['metadata loss','body loss','body timeout','header extension','node','flags','alignment','empty body','size']) {
  test('stateful project simulation halts on '+fault,async t=>{
    t.mock.timers.enable({apis:['setTimeout']})
    const session=new Replay(), fixture=inventoryFixture()
    const cancel=new AbortController()
    const pending=Promise.withResolvers<number[]>()
    const run=session.run(async packet=>{
      if(packet[1]===126)return identity
      const {request,id}=session.pending!
      if(request.kind==='firmware') return [...greeting(metadata.replaceAll('3.7.9','2.6.1'),id)]
      const data=fixture.response(request as Inquiry)
      if(request.kind==='metadata' && request.node===17 && fault==='metadata loss') {
        session.disconnect()
        return pending.promise
      }
      if(request.kind==='open') {
        if(fault==='header extension') data.push(0)
        if(fault==='node') data[1]++
        if(fault==='flags') data[2]=0
        if(fault==='alignment') data[6]++
        if(fault==='empty body') data.fill(0,3,7)
        if(fault==='size') data[3]=1
      }
      if(request.kind==='page' && request.page===1) {
        if(fault==='body timeout') t.mock.timers.tick(3500)
        else session.disconnect()
        return pending.promise
      }
      const frame=[240,0,32,118,51,64,packet[6]-64,packet[7],5,0]
      for(let at=0;at<data.length;at+=7) {
        const part=data.slice(at,at+7)
        frame.push(part.reduce((mask,v,i)=>mask|((v>>7)<<i),0),...part.map(v=>v&127))
      }
      return frame.concat(247)
    },cancel.signal)
    const reason=new Map([['header extension',/Trailing/],['node',/node mismatch/],['flags',/flags/],
      ['alignment',/Unaligned/],['empty body',/Empty project/],['size',/budget/],['body timeout',/timeout/]])
    await assert.rejects(run,reason.get(fault)??/disconnect/)
    const count=session.trace.length
    const last=session.trace.at(-1)!
    if(fault==='metadata loss') {
      assert.equal(last.size,17)
      assert.deepEqual(last.request,{kind:'metadata',node:17,page:0})
    } else if(fault.startsWith('body')) {
      assert.deepEqual(last.request,{kind:'page',page:1})
      assert.equal(session.trace.at(-2)?.accepted,true)
    } else {
      assert.deepEqual(last.request,{kind:'open',node:3000})
      assert.equal(last.size,20)
      assert.equal(last.accepted,true) // valid envelope, invalid descriptor
    }
    assert.equal(session.closed,true)
    assert.equal(session.pending,undefined)
    pending.resolve(identity)
    t.mock.timers.tick(60000)
    await Promise.resolve()
    assert.equal(session.trace.length,count)
  })
}
