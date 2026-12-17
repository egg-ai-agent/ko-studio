import { maxBytes, waveHeader } from '../samples/wave.ts'
import { address, type Backup } from './local-copy.ts'
import { inspectProject } from './project.ts'

const families:[string,RegExp][]=[
  ['Kick',/\b(kick|kik|bd)\b/],['Clap',/\b(clap|handclap)\b/],
  ['Snare',/\b(snare|snr|sd|rim)\b/],['Hi-hat',/\b(hh|hi ?hat|hats?|chh|ohh)\b/],
  ['Cymbal',/\b(ride|crash|cymbal)\b/],['Bass',/\b(bass|sub)\b/],
  ['Percussion',/\b(perc|tom|tambo|shaker|conga|bongo|cowbell)\b/],
  ['Voice',/\b(voice|vox|vocals?)\b/],['Keys',/\b(keys|piano|organ|chord|synth)\b/],
  ['FX',/\b(fx|sweep|noise)\b/],
]
export function family(name:string) {
  const label=name.toLowerCase().replace(/[_-]/g,' ')
  return families.find(([,pattern])=>pattern.test(label))?.[0]??'Other'
}

type Use={project:number,pad:string}
export type Catalogue={uses:Map<number,Use[]>,formats:Map<number,string>,incomplete:number[]}

// The archive session is serial. Retain only small summaries, never a cache of decoded audio.
export async function catalogue(b:Backup,progress:(n:number)=>void=()=>{}) {
  const uses=new Map<number,Use[]>(), formats=new Map<number,string>(), incomplete:number[]=[]
  for(const slot of b.projects.keys()) {
    const bytes=await b.session.request({kind:'project',slot})
    try {
      const project=inspectProject(bytes)
      if(project.unknown.some(k=>/^pads\//i.test(k))) incomplete.push(slot)
      for(const [note,p] of project.assignments) if(p.slot) {
        const list=uses.get(p.slot)??[]
        list.push({project:slot,pad:address(note)})
        uses.set(p.slot,list)
      }
    } catch {incomplete.push(slot)}
  }
  for(const [slot,s] of b.samples) {
    let format='Unsupported'
    if(s.size<=maxBytes) {
      const bytes=await b.session.request({kind:'sample',slot})
      try {
        const h=waveHeader(bytes.buffer as ArrayBuffer)
        format=[h.count===1?'Mono':'Stereo',h.format===1?'PCM'+h.bits:'Float32',h.rate+' Hz'].join(' · ')
      } catch { /* Keep unrecognised audio visible in the list. */ }
    }
    formats.set(slot,format)
    if(formats.size%16===0) progress(formats.size)
  }
  return {uses,formats,incomplete}
}

export function matches(lookup:Catalogue|undefined,id:number,slot:number,format:string,assignment:string) {
  if(!lookup) return true
  if(format && format!==lookup.formats.get(id)) return false
  const uses=lookup.uses.get(id)??[]
  return !assignment || (assignment==='here'?uses.some(u=>u.project===slot):
    assignment==='used'?uses.length>0:uses.length===0)
}
