import { useEffect, useRef, useState } from 'react'
import { inspectBackup } from '../device/reads.ts'
import { comparePattern, gridIssues, inspectProject } from '../device/project.ts'
import { byNote } from '../midi/profile.ts'
import type { Studio } from '../sequencer/studio.ts'
import { readWave } from '../samples/wave.ts'

type Backup=Awaited<ReturnType<typeof inspectBackup>>
type Inspection=ReturnType<typeof inspectProject>
function address(note:number) {
  const pad=byNote.get(note)!
  return pad.group+pad.key
}

export function BackupPanel({studio}:{studio:Studio}) {
  const [backup,setBackup]=useState<Backup>()
  const [project,setProject]=useState<Inspection>()
  const [message,report]=useState('')
  const [busy,reading]=useState(false)
  const [slot,select]=useState(0)
  const [index,pick]=useState(0)
  const session=useRef<Backup>(undefined)
  const lifetime=useRef(0)
  const search=useRef<HTMLInputElement>(null)
  function forget() {
    session.current?.session.close()
    session.current=undefined
    setBackup(undefined)
    setProject(undefined)
    select(0)
    report('')
  }
  useEffect(()=>()=>{
    lifetime.current++
    session.current?.session.close()
  },[])
  async function run(task:()=>Promise<void>) {
    if(busy) return
    reading(true)
    report('')
    try {await task()} catch(e){report(String(e)+' Reopen the backup to retry.')}
    finally {reading(false)}
  }
  function load(file:File) {
    studio.leaveStudio()
    forget()
    void run(async()=>{
      const generation=lifetime.current
      const next=await inspectBackup(file)
      if(generation!==lifetime.current) return next.session.close()
      session.current=next
      setBackup(next)
    })
  }
  function read(slot:number) {
    if(!backup) return
    studio.leaveStudio()
    select(slot)
    setProject(undefined)
    pick(0)
    void run(async()=>setProject(inspectProject(await backup.session.request({kind:'project',slot}))))
  }
  const native=project?.patterns[index]
  const diff=project && native && comparePattern(studio.workspace.doc.pattern,project,native)
  const issues=project && native && gridIssues(project,native)
  return <section className="drawer backup" aria-label="Offline backup inspector">
    <div className="drawer-heading">
      <h3>Backup inspector · experimental</h3>
      <input hidden type="file" accept=".pak,.ppak" ref={search} aria-label="EP backup file"
        onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file) load(file)}}/>
      <button disabled={busy} className="control dark" onClick={()=>search.current?.click()}>Inspect .pak / .ppak</button>
      {backup&&<button className="control" disabled={busy} onClick={forget}>Close backup</button>}
    </div>
    <p>Offline only · select an EP-133 backup. Inspection stops Studio playback. No upload, hardware query or project change.
      Metadata describes the capture. Current device firmware and free storage are unknown.</p>
    {busy && <p>Reading local archive…</p>}
    {message && <p aria-live="polite">{message}</p>}
    {backup && <>
      <p>EP-133 interpretation only. Confirm the archive model independently. Listed slots may be incomplete.</p>
      <p><b>{backup.kind} · {backup.sku} · captured OS {backup.version}</b> · {backup.samples.size} WAV entries · {backup.projects.size} projects</p>
      <div className="drawer-heading">{[...backup.projects.keys()].sort().map(n=>
        <button key={n} className="control" disabled={busy} aria-pressed={slot===n} onClick={()=>read(n)}>P0{n}</button>)}
        {!!backup.samples.size && <select aria-label="Inspect backup sound" value="" disabled={busy}
          onChange={e=>{
            const id=Number(e.target.value)
            if(!id)return
            studio.leaveStudio()
            void run(async()=>{
              const bytes=await backup.session.request({kind:'sample',slot:id})
              const sound=readWave(bytes.buffer as ArrayBuffer)
              report(id+' · '+backup.samples.get(id)?.name+' · '+sound.rate+' Hz · '+sound.channels.length+
                ' ch · '+sound.channels[0].length+' frames')
            })
          }}>
          <option value="">Inspect sound…</option>
          {[...backup.samples].map(([id,s])=><option key={id} value={id}>{id} · {s.name}</option>)}
        </select>}
      </div>
      {project && <>
        <p>{project.bpm??'?'} BPM · {project.assignments.size} pads · {project.patterns.length} patterns · {project.scenes.length} populated scenes · Song order {project.song.join(' → ')||'unknown'} · {project.unknown.length} opaque members</p>
        <details><summary>Pad assignments and scenes</summary>
          <div className="archive-pads">{[...project.assignments].map(([note,p])=>
            <span key={note}>{address(note)} · {p.slot ? p.slot+' '+(backup.samples.get(p.slot)?.name??'unlisted'):'Empty'}</span>)}</div>
          {project.scenes.map(s=><p key={s.number}>Scene {s.number} · A–D {s.patterns.join(' / ')} · {s.meter}</p>)}
        </details>
        {native && diff && <>
          <label>Compare to Studio <select aria-label="Backup pattern" value={index} onChange={e=>pick(Number(e.target.value))}>
            {project.patterns.map((p,i)=><option key={i} value={i}>{p.group}{p.number} · {p.bars} bars</option>)}
          </select></label>
          <p>{native.notes.length} notes in backup · group {native.group} projection adds {diff.added}, removes {diff.removed}.
            {' '}Timing, pitch, velocity and duration only. No transfer available.</p>
          <p>{diff.reasons.join(' · ')}</p>
          <details><summary>Note changes · projected only</summary>
            <div className="archive-pads">
              {[...diff.removals.map(n=>({sign:'−',n})),...diff.additions.map(n=>({sign:'+',n}))].map(({sign,n},i)=>
                <span key={i}>{sign} {address(n.note)} · tick {n.tick} · pitch {n.pitch??'?'} · velocity {n.velocity} · length {n.duration}</span>)}
            </div>
            <p>Reverse check for a straight Studio grid · {issues?.join(' · ')||'No note conflicts detected'}. Sounds and scene changes excluded.</p>
          </details>
          <details><summary>Captured notes · 96 ticks per beat</summary>
            <div className="archive-pads">{native.notes.map(n=><span key={n.offset}>{address(n.note)} · tick {n.tick} · pitch {n.pitch} · velocity {n.velocity} · length {n.duration}</span>)}</div>
          </details>
        </>}
      </>}
    </>}
  </section>
}
