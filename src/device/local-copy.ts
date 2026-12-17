import { banks, byNote, type Group } from '../midi/profile.ts'
import { describe, type Revision } from '../samples/assets.ts'
import { original } from '../samples/edit.ts'
import { maxBytes, readWave } from '../samples/wave.ts'
import { initial, validate } from '../sequencer/library.ts'
import { track } from '../sequencer/pattern.ts'
import { gridIssues, type inspectProject, type NativePattern } from './project.ts'
import type { inspectBackup } from './reads.ts'

export type Backup=Awaited<ReturnType<typeof inspectBackup>>
export type Inspection=ReturnType<typeof inspectProject>
export type Selection={group:Group|'All'} | {pattern:NativePattern,keepTicks?:boolean}
const keepTicks=(s:Selection)=>'pattern' in s && s.keepTicks===true
const gate=(ticks:number)=>Math.min(95,Math.max(5,Math.round(ticks*100/24)))

export function address(note:number) {
  const pad=byNote.get(note)!
  return pad.group+pad.key
}

function sourceLabel(slot:number,name:string) {
  return (String(slot).padStart(3,'0')+' '+name).slice(0,64).trim()
}

// Summarise the requested copy before reading any audio. No inferred pad roles.
export function planCopy(backup:Backup,project:Inspection,selection:Selection) {
  const issues=new Set<string>()
  const native='pattern' in selection?selection.pattern:undefined
  if(native) {
    if(!project.patterns.includes(native)) throw Error('Select a pattern in the current project.')
    if(!native.notes.length) issues.add('No note events')
    for(const issue of gridIssues(project,native,true)) issues.add(issue)
  }
  const changes=keepTicks(selection)?[]:native?.notes.filter(n=>gate(n.duration)*24!==n.duration*100)
    .map(n=>({note:n.note,tick:n.tick,from:n.duration,to:gate(n.duration)}))??[]
  const rows:{note:number,slot:number}[]=[]
  const slots=new Set<number>()
  let bytes=0
  const selected=banks.filter(bank=>!('group' in selection)||selection.group==='All'||selection.group===bank.group)
  for(const {pads} of selected) for(const {note} of pads) {
    if(native && !native.notes.some(n=>n.note===note)) continue
    const slot=project.assignments.get(note)?.slot
    if(!slot) continue
    rows.push({note,slot})
    if(slots.has(slot)) continue
    slots.add(slot)
    const member=backup.samples.get(slot)
    if(!member) issues.add('Missing WAV for slot '+slot)
    else {
      bytes+=member.size
      if(member.size>maxBytes) issues.add('Slot '+slot+' exceeds 24 MiB')
    }
  }
  if(!rows.length) issues.add('No assigned sounds in this selection')
  if(bytes>127*1048576) issues.add('Select fewer pads to fit a portable project')
  return {rows,bytes,slots:slots.size,changes,issues:[...issues]}
}

export async function readSource(backup:Backup,slot:number) {
  const entry=backup.samples.get(slot)
  if(!entry || entry.size>maxBytes) throw Error('Missing WAV or source exceeds 24 MiB.')
  const bytes=await backup.session.request({kind:'sample',slot})
  const file=bytes.buffer as ArrayBuffer
  const sound=readWave(file)
  let peak=0
  const peaks=Array<number>(80).fill(0)
  for(const channel of sound.channels) for(let i=0;i<channel.length;i++) {
    const bin=Math.floor(i*peaks.length/channel.length)
    const value=Math.abs(channel[i])
    peaks[bin]=Math.max(peaks[bin],value)
    peak=Math.max(peak,value)
  }
  if(peak>1) throw Error('Source exceeds full scale. Normalise a copy before use.')
  return {slot,name:sourceLabel(slot,entry.name),file,sound,peaks}
}

// Stage validated local assets in memory. The UI owns the explicit save action.
// A native group pattern is a new software loop, never merged into other music.
export async function prepareCopy(backup:Backup,project:Inspection,selection:Selection,title:string,acceptGates=false) {
  const plan=planCopy(backup,project,selection)
  if(plan.issues.length) throw Error(plan.issues.join(' · '))
  if(plan.changes.length && !acceptGates) throw Error('Review the proposed gate changes first.')
  if(!title.trim() || title.trim().length>48) throw Error('Name the copy using 1–48 characters.')
  const doc=initial(), p=doc.pattern
  const native='pattern' in selection?selection.pattern:undefined
  p.name=title.trim()
  p.bars=native?.bars??1
  if(native) p.bpm=project.bpm!
  p.tracks=[]
  const files=new Map<string,ArrayBuffer>()
  const refs=new Map<number,Revision>()
  for(const {note,slot} of plan.rows) {
    let ref=refs.get(slot)
    if(!ref) {
      try {
        const {name,file,sound}=await readSource(backup,slot)
        ref=await describe(name,file,original(sound))
        refs.set(slot,ref)
        files.set(ref.asset,file)
      } catch(error) {throw Error('Slot '+slot+' · '+String(error))}
    }
    if(backup.session.isClosed) throw Error('Backup closed.')
    const row=track(note,'Perc')
    row.name=ref.name.slice(0,48)
    Object.assign(row.instrument,{source:'sample',clip:ref,gated:!!native})
    if(native) for(const n of native.notes) if(n.note===note)
      row.steps[n.tick/24]={velocity:n.velocity,probability:100,duration:gate(n.duration),
        ...(keepTicks(selection)?{ticks:n.duration}:{})}
    p.tracks.push(row)
  }
  return {doc:validate(doc),files}
}
