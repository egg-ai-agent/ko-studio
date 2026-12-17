import { banks, byNote, type Group } from '../midi/profile.ts'
import { lengthOf, type Pattern } from '../sequencer/pattern.ts'
import { members } from './archive.ts'

// Structural evidence only. A consistent stride is insufficient to decode musical events.
export function patternLayout(bytes:Uint8Array) {
  if(bytes.length<4) return
  const word=bytes[2]+256*bytes[3], payload=bytes.length-4
  const stride=word>0 && payload>0 && payload%word===0?payload/word:undefined
  return {marker:bytes[0],second:bytes[1],word,stride}
}

export interface NativeNote {
  tick:number
  duration:number
  note:number
  pitch:number
  velocity:number
  flag:number
  offset:number
}
export interface NativePattern {
  group:Group
  number:number
  bars:number
  notes:NativeNote[]
  other:number
}
interface NativePad {slot:number,root:number,midi:number,length:number}

function groupBank(raw:string) {
  return banks.find(b=>b.group===raw.toUpperCase())!
}

export function inspectProject(tar:Uint8Array) {
  const entries=members(tar)
  const assignments=new Map<number,NativePad>()
  const patterns:NativePattern[]=[]
  const opaquePatterns:{label:string,bytes:number}[]=[]
  const unknown:string[]=[]
  const seen=new Set<string>()
  let bpm:number|undefined
  const scenes:{number:number,patterns:number[],meter:string}[]=[]
  let song:number[]=[]
  for(const [name,{bytes,offset}] of entries) {
    const canonical=name.toLowerCase()
    if(seen.has(canonical)) throw Error('Ambiguous project member.')
    seen.add(canonical)
    const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.length)
    const pad=/^pads\/([a-d])\/p(0[1-9]|1[0-2])$/i.exec(name)
    const pattern=/^patterns\/([a-d])(\d{2})$/i.exec(name)
    if(pad && [26,27].includes(bytes.length) && !bytes[0]) {
      const note=groupBank(pad[1]).pads[Number(pad[2])-1].note
      const slot=view.getUint16(1,true)
      if(slot>999 || assignments.has(note)) throw Error('Ambiguous pad assignment.')
      assignments.set(note,{slot,root:bytes[24],midi:bytes[3],length:bytes.length})
    } else if(pattern && bytes.length>=4 && !bytes[0] && bytes[1]>=1 && bytes[1]<=99 &&
        bytes.length===4+view.getUint16(2,true)*8 && Number(pattern[2])>0) {
      const bank=groupBank(pattern[1])
      const row:NativePattern={group:bank.group,number:Number(pattern[2]),bars:bytes[1],notes:[],other:0}
      for(let at=4;at<bytes.length;at+=8) {
        const index=bytes[at+2]/8
        if(!Number.isInteger(index)||index>11) {row.other++;continue}
        row.notes.push({note:bank.pads[index].note,tick:view.getUint16(at,true),pitch:bytes[at+3],
          velocity:bytes[at+4],duration:view.getUint16(at+5,true),flag:bytes[at+7],offset:offset+at})
      }
      patterns.push(row)
    } else if(name==='settings' && [222,224].includes(bytes.length)) {
      const tempo=view.getFloat32(4,true)
      if(Number.isFinite(tempo)&&tempo>=40&&tempo<400) bpm=tempo
      else unknown.push(name)
    } else if(name==='scenes' && bytes.length===712) {
      for(let i=0;i<99;i++) {
        const start=7+i*6
        const patterns=Array.from(bytes.subarray(start,start+4))
        if(patterns.some(Boolean)) scenes.push({number:i+1,patterns,meter:bytes[start+4]+'/'+bytes[start+5]})
      }
      if(bytes[612]<=99) song=Array.from(bytes.subarray(613,613+bytes[612]))
      else unknown.push('song order')
    } else {
      // 2.6.1 also produced version-1 pattern records. Keep them visible
      // without interpreting their shorter events as the older note layout.
      if(pattern) opaquePatterns.push({label:pattern[1].toUpperCase()+pattern[2],bytes:bytes.length})
      unknown.push(name)
    }
  }
  return {entries,bpm,assignments,patterns,opaquePatterns,scenes,song,unknown,directoriesOnly:entries.size===0}
}

// A dry-run projection only. A sample ID is never inferred from a Studio label.
export function comparePattern(current:Pattern,backup:ReturnType<typeof inspectProject>,native:NativePattern) {
  const events:{tick:number,duration:number,note:number,velocity:number,pitch:number|null}[]=[]
  const reasons=new Set<string>()
  const solo=current.tracks.some(t=>t.solo)
  if(native.notes.some(n=>n.flag)) reasons.add('Unknown note flags must be retained')
  if(backup.unknown.length) reasons.add('Opaque project fields need preservation')
  if(backup.scenes.some(s=>s.patterns['ABCD'.indexOf(native.group)]===native.number && s.meter!=='4/4'))
    reasons.add('Scene meter differs from 4/4')
  if(native.other) reasons.add('Automation or unknown events need preservation')
  if(native.bars!==current.bars) reasons.add('Different bar counts')
  if(backup.bpm!==current.bpm) reasons.add('Project tempo differs or is unknown')
  if(current.swing!==50) reasons.add('Swing baked into timing risks double swing')
  for(const t of current.tracks) {
    if(byNote.get(t.note)?.group!==native.group) continue
    if(t.mute||solo&&!t.solo) {reasons.add('Muted or excluded rows omitted');continue}
    const pad=backup.assignments.get(t.note)
    for(const [step,h] of t.steps.slice(0,lengthOf(current)).entries()) {
      if(!h) continue
      if(h.probability!==100) {reasons.add('Chance needs a performance decision');continue}
      if(t.instrument.source!=='midi') reasons.add('Local or automatic source has no confirmed device equivalent')
      if(!pad?.slot) reasons.add('Missing device pad sound')
      const swing=24*(current.swing-50)/50
      const position=step*24+(step%2?swing:0)
      const length=(t.instrument.source==='sample'?h.ticks:undefined)??(24+(step%2?-swing:swing))*h.duration/100
      if(!Number.isInteger(position)||!Number.isInteger(length)) reasons.add('Timing rounded to device ticks')
      const tone=t.instrument.tone
      if(tone && !tone.bypass && (tone.filter!=='off'||tone.drive) && t.instrument.source!=='midi')
        reasons.add('Local filters and drive excluded')
      if(t.instrument.source!=='midi' && (t.instrument.tune||t.instrument.choke||t.instrument.pan||
          t.instrument.gated||t.instrument.level||t.instrument.attack||t.instrument.release))
        reasons.add('Software mixer, tune, choke and envelopes require review')
      events.push({tick:Math.round(position),duration:Math.max(1,Math.round(length)),note:t.note,
        velocity:h.velocity,pitch:pad && pad.root<=127?pad.root:null})
    }
  }
  if(events.length+native.other>65535) reasons.add('Header event limit exceeded')
  if(events.some(e=>e.pitch===null)) reasons.add('Unknown root pitch')
  const key=(n:typeof events[number])=>[n.tick,n.note,n.pitch,n.duration,n.velocity].join('/')
  const removals=native.notes.slice()
  const additions=events.filter(event=>{
    const index=removals.findIndex(n=>key(n)===key(event))
    if(index<0) return true
    removals.splice(index,1)
    return false
  })
  return {events,additions,removals,added:additions.length,removed:removals.length,reasons:[...reasons]}
}

// Reverse conversion preflight. Never quantise, flatten or relabel the user's music silently.
export function gridIssues(backup:ReturnType<typeof inspectProject>,native:NativePattern,allowGateRounding=false) {
  const issues=new Set<string>()
  const cells=new Set<string>()
  if(![1,2,4].includes(native.bars)) issues.add('Unsupported loop length')
  if(!backup.bpm || !Number.isInteger(backup.bpm) || backup.bpm>240) issues.add('Tempo unavailable or outside the Studio grid')
  if(native.other) issues.add('Automation or unknown records')
  if(backup.scenes.some(s=>s.patterns['ABCD'.indexOf(native.group)]===native.number && s.meter!=='4/4'))
    issues.add('Non-4/4 scene')
  for(const n of native.notes) {
    const pad=backup.assignments.get(n.note)
    if(!pad?.slot) issues.add('Unassigned or unknown sound')
    if(pad?.root!==n.pitch) issues.add('Per-hit pitch')
    if(n.tick%24 || n.tick>=native.bars*384) issues.add('Off-grid or out-of-loop timing')
    if(n.velocity<1 || n.velocity>127) issues.add('Unsupported velocity')
    if(n.duration===0) issues.add('Invalid zero-length note')
    if(n.pitch>127) issues.add('Unsupported pitch')
    const gate=n.duration*100/24
    if(!allowGateRounding && (gate<5||gate>95||!Number.isInteger(gate))) issues.add('Gate length needs rounding or clipping')
    const cell=n.note+'/'+Math.round(n.tick/24)
    if(cells.has(cell)) issues.add('Multiple hits in one step')
    cells.add(cell)
  }
  return [...issues]
}

// Offline fixture compiler. Restrict changes to known velocity fields in an
// existing, validated member. No archive creation, adapter or download path.
export function velocityTrial(input:Uint8Array,group:Group,number:number,values:number[]) {
  const project=inspectProject(input)
  const matches=project.patterns.filter(p=>p.group===group && p.number===number)
  if(matches.length!==1 || values.length!==matches[0].notes.length ||
    values.some(n=>!Number.isInteger(n)||n<1||n>127)) throw Error('Invalid velocity trial.')
  const copy=new Uint8Array(input)
  matches[0].notes.forEach((n,i)=>{copy[n.offset+4]=values[i]})
  return copy
}
