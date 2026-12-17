import type { Backup, Inspection } from './local-copy.ts'
import { hit, type Voice } from '../sequencer/pattern.ts'
import { validate, type Project } from '../sequencer/library.ts'

// An original Studio rhythm for one observed factory layout. The note
// numbers identify pads. The slot numbers identify the referenced WAVs.
interface Part {
  note:number
  slot:number
  sample:string
  name:string
  voice:Voice
  level:number
  hits:[step:number,velocity:number][]
}
const parts:Part[]=[
  {note:36,slot:1,sample:'micro kick',name:'Kick',voice:'Kick',level:-4,
    hits:[[1,116],[5,108],[9,113],[13,109]]},
  {note:38,slot:300,sample:'nt clap',name:'Clap',voice:'Clap',level:-7,
    hits:[[5,103],[13,108]]},
  {note:44,slot:218,sample:'nt hh open',name:'Open hat',voice:'Open hat',level:-10,
    hits:[[3,88],[7,78],[11,90],[15,83]]},
  {note:43,slot:200,sample:'nt hh closed',name:'Closed hat',voice:'Closed hat',level:-10,
    hits:[[2,48],[4,63],[8,57],[10,46],[12,68],[16,51]]},
  {note:42,slot:317,sample:'nt tambo',name:'Tambourine',voice:'Perc',level:-11,
    hits:[[4,55],[7,72],[12,60],[15,79]]},
  {note:45,slot:343,sample:'nt perc',name:'Percussion',voice:'Tom',level:-9,
    hits:[[8,81],[14,64]]},
]

export function hasFactoryKit(backup:Backup,project:Inspection,slot:number) {
  return slot===1 && backup.kind==='factory' && backup.sku==='TE032AS001' &&
    backup.version==='1.1.0' && backup.model==='EP-133' &&
    parts.every(p=>project.assignments.get(p.note)?.slot===p.slot && backup.samples.get(p.slot)?.name===p.sample)
}

export function addHouseBeat(doc:Project) {
  const p=doc.pattern
  if(p.bars!==1||p.tracks.some(row=>row.instrument.source!=='sample'||row.steps.some(Boolean)))
    throw Error('The house rhythm requires a new, local grid.')
  const rows=parts.map(({note})=>{
    const row=p.tracks.find(t=>t.note===note)
    if(!row) throw Error('Missing an expected factory pad.')
    return row
  })
  p.tracks=[...rows,...p.tracks.filter(row=>!rows.includes(row))]
  p.swing=54
  parts.forEach(({name,voice,level,hits},i)=>{
    const row=rows[i]
    row.name=name
    row.voice=voice
    row.instrument.level=level
    if(voice==='Open hat'||voice==='Closed hat') row.instrument.choke=1
    for(const [step,velocity] of hits) row.steps[step-1]=hit(velocity)
  })
  validate(doc)
}
