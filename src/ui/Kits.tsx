import { useEffect, useState } from 'react'
import { manualExchange } from '../device/exchange.ts'
import { nightShift } from '../sequencer/night-shift.ts'
import { applyKit, kits, makeKit, type Kit } from '../sequencer/kits.ts'
import { pack, restoreBundle, type Content } from '../sequencer/bundle.ts'
import type { Studio } from '../sequencer/studio.ts'
import { download } from './Mixer.tsx'

export function Kits({studio}:{studio:Studio}) {
  const work=studio.workspace
  const [title,setTitle]=useState('My kit')
  const [items,list]=useState<string[]>([])
  const [message,report]=useState('')
  const [busy,setBusy]=useState(false)
  const [space,setSpace]=useState('')
  async function refresh(){
    list(await kits.names())
    const estimate=await navigator.storage?.estimate?.()
    if(estimate?.quota) setSpace(Math.ceil((estimate.usage??0)/1048576)+' / '+Math.floor(estimate.quota/1048576)+' MiB used by site')
  }
  useEffect(()=>{void refresh().catch(e=>report(String(e)))},[])
  async function run(task:()=>Promise<string>) {
    if(busy) return
    setBusy(true)
    try { report(await task());await refresh() }
    catch(e) {report(e instanceof DOMException && e.name==='ConstraintError'?'Kit name already used. Choose another.':String(e))}
    finally {setBusy(false)}
  }
  async function save(kit:Kit,previous?:string) {
    await kits.save(kit,previous)
    return 'Saved kit “'+kit.name+'”'
  }
  async function exportFile(doc:Content) {
    const name=doc.kind==='kit'?doc.value.name+'.kokit':doc.value.pattern.name+'.kostudio'
    download(await pack(doc),name)
    return 'Packed '+name+' with referenced originals.'
  }
  async function demo() {
    const current=work.doc
    studio.leaveStudio()
    const next=await nightShift()
    if(work.doc!==current || !work.snapshot().ready) throw Error('Workspace changed. Try opening Night shift again.')
    studio.leaveStudio()
    work.replace(next)
    studio.local.bank.sync(work.doc.pattern.tracks,true)
    return 'Night shift loaded. Press Play to listen or Undo to restore the previous project.'
  }
  async function restore(file:File) {
    const content=await restoreBundle(file)
    if(content.kind==='kit') {
      const kit=content.value
      if(items.includes(kit.name)) {
        const name=prompt('Kit already exists. Name the imported copy',kit.name.slice(0,40)+' import')?.trim()
        if(!name) return 'Import cancelled.'
        kit.name=name
        kit.id=crypto.randomUUID()
      }
      return save(kit)
    }
    studio.leaveStudio()
    work.replace(content.value)
    studio.local.bank.sync(work.doc.pattern.tracks,true)
    return 'Project restored with audio. Undo restores the previous project.'
  }
  return <div className="kit-library">
    <div className="drawer-heading">
      <h3>Kits &amp; portable projects</h3>
      <span>{space}</span>
      <button className="control dark" onClick={()=>run(()=>exportFile({kind:'project',value:work.doc}))}>Export project</button>
      <label className="control bundle">Import project / kit<input type="file" aria-label="Import bundle"
        accept=".kostudio,.kokit" disabled={busy} onChange={e=>{
          const file=e.target.files?.[0]
          e.target.value=''
          if(file) void run(()=>restore(file))
        }}/></label>
    </div>
    <div className="drawer-heading">
      <button className="control" disabled={busy||!work.snapshot().ready} onClick={()=>run(demo)}>Open Night shift</button>
      <span>Bass mix · 126 BPM · four bars · six local pads · Undo restores your project</span>
    </div>
    <div className="drawer-heading">
      <button className="control" disabled={busy||!work.snapshot().ready} onClick={()=>run(async()=>{
        if(studio.transport.running) throw Error('Stop playback before converting samples.')
        const {file,manifest}=await manualExchange(work.doc)
        download(file,manifest.title+' - manual.zip')
        const count=manifest.samples.length,missing=manifest.rows.length-count
        return count+' WAVs · '+(manifest.wavBytes/1048576).toFixed(2)+' MiB · '+missing+' rows without WAVs. See README.txt for assignments.'
      })}>Export manual ZIP</button>
      <span>Local project · edited sample WAVs, pad map and beat sheet. MIDI and preview rows are reference only. No upload.</span>
    </div>
    <p>Project bundles carry the pattern, instruments and original WAVs. JSON stores references only.
      Kits apply by pad, preserving notes and unmatched rows. No device changes.</p>
    <div className="drawer-heading">
      <input aria-label="Kit name" maxLength={48} value={title} onChange={e=>setTitle(e.target.value)}/>
      <button className="control" disabled={!title.trim()||busy} onClick={()=>run(async()=>{
        const kit=makeKit(work.doc,title.trim())
        const message=await save(kit)
        work.edit(d=>{d.kitId=kit.id})
        return message
      })}>Save kit</button>
      <span aria-live="polite">{busy?'Working…':message}</span>
    </div>
    {items.map(name=><div className="snapshot" key={name}>
      <strong>{name}</strong>
      <button className="control" onClick={()=>run(async()=>{
        const kit=await kits.read(name)
        studio.leaveStudio()
        work.edit(d=>applyKit(d,kit))
        setTitle(name)
        return 'Applied '+name+'. Undo restores the previous sounds.'
      })}>Load kit</button>
      <button className="control" onClick={()=>run(async()=>{
        const kit=await kits.read(name)
        const label=prompt('Name the new kit',name.slice(0,43)+' copy')?.trim()
        if(!label) return ''
        return save({...kit,name:label,id:crypto.randomUUID()})
      })}>Duplicate kit</button>
      <button className="control" onClick={()=>run(async()=>{
        const label=prompt('Rename kit',name)?.trim()
        if(!label||label===name) return ''
        return save({...await kits.read(name),name:label},name)
      })}>Rename kit</button>
      <button className="control" onClick={()=>run(async()=>exportFile({kind:'kit',value:await kits.read(name)}))}>Export kit</button>
      <button className="control" onClick={()=>run(async()=>{
        if(!confirm('Delete kit “'+name+'”? Assigned sounds stay in your projects.'))return ''
        await kits.remove(name)
        return 'Removed kit.'
      })}>Delete kit</button>
    </div>)}
  </div>
}
