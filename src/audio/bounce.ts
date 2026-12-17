import { activeTracks, lengthOf, localGate, type Pattern } from '../sequencer/pattern.ts'
import { route, seeded } from '../sequencer/instrument.ts'
import { stepMs, swingDelay } from '../sequencer/timing.ts'
import type { Project } from '../sequencer/library.ts'
import { writeWave } from '../samples/wave.ts'
import { Bank, VoiceBus } from './instruments.ts'

export function audible(p:Pattern) {
  const solo=p.tracks.some(t=>t.solo)
  return p.tracks.filter(t=>!t.mute && (!solo||t.solo) && t.steps.slice(0,lengthOf(p)).some(h=>h&&h.probability))
}

export function checkRender(p:Pattern,output:boolean) {
  const rows=audible(p)
  if(!rows.length) throw Error('No unmuted steps to render.')
  const midi=rows.filter(t=>route(t.instrument,output)==='midi')
  if(midi.length) throw Error('Cannot render MIDI tracks. Mute or reassign '+midi.map(t=>t.name).join(', ')+'.')
  return rows
}

export function score({pattern:p,seed}:Project) {
  const step=stepMs(p.bpm)
  return Array.from({length:lengthOf(p)},(_,index)=>{
    const shift=swingDelay(index,p.swing,step)
    const duration=step+(index%2?-shift:swingDelay(1,p.swing,step))
    return {at:(index*step+shift)/1000,duration:duration/1000,hits:activeTracks(p,index,seeded(seed,index))}
  })
}

export async function bounce(doc:Project,output:boolean,tail:boolean) {
  const p=doc.pattern, rows=checkRender(p,output)
  const bank=new Bank()
  bank.sync(rows.filter(t=>t.instrument.source==='sample'))
  await bank.prepare(rows,output)
  const rate=48000
  const length=Math.round(lengthOf(p)*stepMs(p.bpm)*rate/1000)+(tail?rate*2:0)
  const ctx=new OfflineAudioContext(2,length,rate)
  const bus=new VoiceBus(ctx)
  for(const {at,duration,hits} of score(doc)) {
    for(const h of hits) bus.hit(bank.get(h.track)!,h.track.instrument,h.velocity,at,localGate(h,duration,stepMs(p.bpm)/1000))
  }
  const result=await ctx.startRendering()
  const channels=[result.getChannelData(0),result.getChannelData(1)]
  let peak=0
  for(const c of channels) for(let i=0;i<c.length;i++) peak=Math.max(peak,Math.abs(c[i]))
  if(peak>1) throw Error('Mix clips. Lower track levels before rendering.')
  if(!peak) throw Error('Silent render. Check probability, seed and sample levels.')
  return {file:writeWave({rate,channels}),peak,length}
}
