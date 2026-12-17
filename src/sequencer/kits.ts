import { database, validId, type Revision } from '../samples/assets.ts'
import { initial, validate, type Project } from './library.ts'
import { track, type Track } from './pattern.ts'

export type Slot = Pick<Track,'name'|'note'|'voice'|'instrument'>
export interface Kit {
  version:1
  id:string
  name:string
  slots:Slot[]
}

export function makeKit(doc:Project,name:string):Kit {
  return validateKit({version:1,id:crypto.randomUUID(),name,slots:doc.pattern.tracks.map(
    ({name,note,voice,instrument})=>({name,note,voice,instrument:structuredClone(instrument)}))})
}

export function validateKit(raw:unknown):Kit {
  const kit=raw as Kit
  if (kit?.version!==1 || !validId(kit.id) || typeof kit.name!=='string' || !kit.name.trim() ||
    kit.name.length>48 || Object.keys(kit).sort().join(' ')!=='id name slots version' ||
    !Array.isArray(kit.slots) || kit.slots.length>48) throw Error('Invalid kit.')
  const doc=initial()
  doc.pattern.tracks=kit.slots.map(slot=>{
    if (!slot || Object.keys(slot).sort().join(' ')!=='instrument name note voice') throw Error('Invalid kit pad.')
    return {...track(slot.note,slot.voice),...slot}
  })
  validate(doc)
  return kit
}

export function applyKit(doc:Project,kit:Kit) {
  validateKit(kit)
  const rows=doc.pattern.tracks
  // Pad addresses join kit sounds to existing notes, even in a reordered pattern.
  for (const slot of kit.slots) {
    let row=rows.find(t=>t.note===slot.note)
    if (!row) { row=track(slot.note,slot.voice);rows.push(row) }
    Object.assign(row,structuredClone(slot))
    // The kit is a template. Instances get independent IDs on every load.
    row.instrument.id=crypto.randomUUID()
  }
  doc.kitId=kit.id
}

export function assign(doc:Project,note:number,ref:Revision,linked:boolean) {
  let row=doc.pattern.tracks.find(t=>t.note===note)
  if (!row) {
    row=track(note,'Perc')
    row.name=ref.name.slice(0,48)
    doc.pattern.tracks.push(row)
  }
  Object.assign(row.instrument,{source:'sample',clip:ref,linked})
}

export function updateLinked(doc:Project,ref:Revision) {
  for (const {instrument:i} of doc.pattern.tracks)
    if (i.linked && i.clip?.soundId===ref.soundId) i.clip=ref
}

export const kits={
  async names() {
    return (await database('kits','readonly',s=>s.getAllKeys())).map(String)
  },
  async read(name:string) {
    return validateKit(await database('kits','readonly',s=>s.get(name)))
  },
  async save(kit:Kit,previous?:string,assets?:Map<string,ArrayBuffer>) {
    validateKit(kit)
    await database('kits','readwrite',s=>{
      if (previous && previous!==kit.name) s.delete(previous)
      return s.add(kit,kit.name)
    },assets)
  },
  remove:(name:string)=>database('kits','readwrite',s=>s.delete(name)),
}
