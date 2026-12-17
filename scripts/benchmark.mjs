// Optional macOS diagnostic. Uses the app transport and a fresh virtual endpoint.
// No app server, physical device, microphone or user browser profile is required.
import { chromium } from '@playwright/test'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { stripTypeScriptTypes } from 'node:module'
import { randomUUID } from 'node:crypto'

const interval = 60000/126/24
function stats(values) {
  if (values.length !== 768) throw Error('Expected 768 pulses, received '+values.length)
  const errors = values.map((t,i) => t - values[0] - i * interval)
  const sorted = errors.map(Math.abs).sort((a,b) => a-b)
  const variance = errors.slice(1).reduce((sum,e,i) => sum + (e - errors[i])**2,0) / (errors.length-1)
  return { n:values.length, drift:errors.at(-1), p95:sorted[Math.floor(values.length*.95)],
    max:sorted.at(-1), rmsJitter:Math.sqrt(variance) }
}

async function run({ label, load }) {
  const { Transport } = await import('/sequencer/timing.ts')
  const access = await navigator.requestMIDIAccess({sysex:false})
  const matches = [...access.outputs.values()].filter(o => o.name === label)
  if (matches.length !== 1 || access.sysexEnabled) throw Error('Expected one isolated virtual destination')
  const out = matches[0]
  await out.open()
  const timestamps = [], lead = []
  let frames = 0
  const transport = new Transport({
    pulse(at) {
      if (out.name !== label || out.state !== 'connected') throw Error('Virtual port unavailable')
      if (timestamps.length >= 768) return
      lead.push(at-performance.now())
      timestamps.push(at)
      out.send([0xf8],at)
    },
    step() {}, flush() {}, stopped() {},
  })
  const main = document.querySelector('main')
  main.replaceChildren()
  const controls = Array.from({length:96}, () => main.appendChild(document.createElement('button')))
  function draw() {
    if (!transport.running) return
    const start = performance.now()
    frames++
    controls.forEach((b,i) => {
      b.textContent = 'Pad '+i+' '+frames
      b.style.background = i%16 === frames%16 ? 'orange' : 'silver'
    })
    while (performance.now()-start < 7) { /* hold the main thread for the rest of the workload */ }
    requestAnimationFrame(draw)
  }
  transport.play('master')
  if (load) draw()
  await new Promise(resolve => setTimeout(resolve,15700))
  transport.stop()
  await out.close()
  return { timestamps, frames, minLead:Math.min(...lead), clear:typeof out.clear==='function' }
}

// Exercise the production Studio, transport, voice arbitration and sender.
// Expose a single guarded proxy for the freshly created virtual destination.
async function stacked({label,sizes}) {
  const {Studio} = await import('/sequencer/studio.ts')
  const {MidiSession} = await import('/midi/session.ts')
  const {track,hit} = await import('/sequencer/pattern.ts')
  const {pads} = await import('/midi/profile.ts')
  const access = await navigator.requestMIDIAccess({sysex:false})
  const ports = [...access.outputs.values()].filter(o=>o.name === label)
  if (access.sysexEnabled || ports.length !== 1) throw Error('Missing unique virtual receiver')
  const out = ports[0]
  const expected = [], sent = []
  const proxy = {
    name:label,id:out.id,get connection(){return out.connection},get state(){return out.state},
    open:()=>out.open(), close:()=>out.close(),
    send(packet,at) {
      if (out.name!==label || out.state!=='connected' || ![128,144].includes(packet[0])) throw Error('Unexpected output')
      sent.push(packet.join(' '))
      out.send(packet,at)
    },
  }
  const midi = new MidiSession()
  const studio = new Studio(midi)
  await studio.workspace.restore()
  await midi.connect(async()=>({inputs:new Map(),outputs:new Map([[out.id,proxy]])}))
  await out.open()
  midi.select('output',out.id)
  for (let i=0;!midi.hasOutput && i<50;i++) await new Promise(r=>setTimeout(r,10))
  if(!midi.hasOutput) throw Error('Virtual destination did not open')
  studio.workspace.edit(({pattern})=>{
    pattern.bars=4
    pattern.tracks=pads.map(({note},r)=>{
      const row=track(note,'Perc')
      row.steps=row.steps.map((_,i)=>r<sizes[i%sizes.length]?hit(100):null)
      return row
    })
  })
  for (let i=0;i<64;i++) {
    const rows=pads.slice(0,sizes[i%sizes.length])
    for(const status of [144,128]) for(const pad of rows)
      expected.push([status,pad.note,status===144?100:0].join(' '))
  }
  let frames=0
  const draw=()=>{
    if(!studio.transport.running)return
    const start=performance.now()
    frames++
    document.querySelector('main').textContent='Step '+studio.transport.position(64).index
    while(performance.now()-start<7) {}
    requestAnimationFrame(draw)
  }
  await studio.play()
  draw()
  // Stop after the last gate, without submitting attacks for a second loop.
  const original=midi.schedule.bind(midi)
  midi.schedule=(note,channel,velocity,at,length)=>{
    if(studio.transport.position(64,at).index===0) return 'busy'
    return original(note,channel,velocity,at,length)
  }
  await new Promise(r=>setTimeout(r,7700))
  studio.stop()
  await out.close()
  return {frames,expected,sent}
}

if (process.platform !== 'darwin') throw Error('This optional CoreMIDI diagnostic requires macOS.')
const dir = mkdtempSync(join(tmpdir(),'ko-clock-'))
const binary = join(dir,'receiver')
const label = 'KO clock '+randomUUID().slice(0,12)
let receiver, browser
try {
  execFileSync('clang',['-Wno-deprecated-declarations','-framework','CoreMIDI','-framework','CoreFoundation',
    '-framework','CoreAudio','-o',binary,'scripts/clock-receiver.c'])
  receiver = spawn(binary,[label])
  const ready = await Promise.race([once(receiver.stdout,'data'),once(receiver,'exit')])
  if (String(ready[0]).trim() !== 'Ready') throw Error('Cannot create CoreMIDI receiver')
  let raw = ''
  receiver.stdout.on('data',data => { raw += data })
  browser = await chromium.launch({channel:'chrome'})
  const origin = 'http://127.0.0.1:4146'
  const context = await browser.newContext({serviceWorkers:'block'})
  const modules = new Map(['sequencer/timing','sequencer/pattern','sequencer/studio','sequencer/library',
    'audio/preview','midi/profile','midi/ports','midi/session','midi/codec'].map(key=>[
    origin+'/'+key+'.ts', stripTypeScriptTypes(readFileSync('src/'+key+'.ts','utf8')),
  ]))
  await context.route('**/*',route => {
    const url = route.request().url()
    if (url === origin+'/') return route.fulfill({contentType:'text/html',body:'<main></main>'})
    if (modules.has(url)) return route.fulfill({contentType:'text/javascript',body:modules.get(url)})
    return route.abort()
  })
  await context.grantPermissions(['midi','midi-sysex'],{origin})
  const page = await context.newPage()
  await page.goto(origin)
  const report = { chrome:browser.version(), bpm:126, units:'ms', runs:[] }
  for (const load of process.argv.includes('--stacks-only') ? [] : [false,true]) {
    raw = ''
    const {timestamps,...details} = await page.evaluate(run,{label,load})
    const pairs = raw.trim().split('\n').filter(Boolean).map(line=>line.split(' ').map(Number))
    report.runs.push({load,...details,planned:stats(timestamps),packet:stats(pairs.map(p=>p[0])),
      callback:stats(pairs.map(p=>p[1]))})
  }
  raw=''
  const sizes=[2,3,6,12,16,24,32,48]
  const {frames,expected,sent}=await page.evaluate(stacked,{label,sizes})
  const received=raw.trim().split('\n').filter(s=>s.startsWith('note ')).map(line=>line.split(' '))
  const notes=received.map(parts=>parts.slice(2).join(' '))
  const groups=Map.groupBy(received,x=>x[1]+'-'+x[2])
  const same=(a,b)=>JSON.stringify(a.toSorted())===JSON.stringify(b.toSorted())
  report.stacks={sizes,frames,expected:expected.length,submitted:sent.length,received:notes.length,
    groups:groups.size, allSubmitted:same(sent,expected),allReceived:same(notes,expected),
    sameOrder:JSON.stringify(sent)===JSON.stringify(notes),
    completeGroups:groups.size===128 && [...groups.values()].every((group,i)=>{
      const n = sizes[Math.floor(i/2)%sizes.length]
      const start = [...groups.values()].slice(0,i).reduce((sum,g)=>sum+g.length,0)
      return group.length===n && same(group.map(p=>p.slice(2).join(' ')),expected.slice(start,start+n))
    })}
  console.log(JSON.stringify(report,null,2))
  if (!report.stacks.allSubmitted || !report.stacks.allReceived || !report.stacks.completeGroups) process.exitCode = 1
} finally {
  receiver?.stdin.end()
  await browser?.close()
  rmSync(dir,{recursive:true,force:true})
}
