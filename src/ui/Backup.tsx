import { memo, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { addHouseBeat, hasFactoryKit } from '../device/factory-house.ts'
import { inspectBackup } from '../device/reads.ts'
import { comparePattern, gridIssues, inspectProject } from '../device/project.ts'
import { address, prepareCopy, readSource, type Backup, type Inspection, type Selection } from '../device/local-copy.ts'
import { banks, byNote, type Group } from '../midi/profile.ts'
import { storeFiles } from '../samples/assets.ts'
import { original } from '../samples/edit.ts'
import { SamplePlayer } from '../samples/player.ts'
import { shelf } from '../samples/shelf.ts'
import { kits, makeKit } from '../sequencer/kits.ts'
import type { Studio } from '../sequencer/studio.ts'
import { ArchiveCopy } from './ArchiveCopy.tsx'
import { catalogue, family, matches, type Catalogue } from '../device/catalogue.ts'
import { NativeMembers } from './NativeMembers.tsx'
import './archive.css'

type Source=Awaited<ReturnType<typeof readSource>>
interface Props {studio:Studio,showStudio:(group:Group)=>void}

export const BackupPanel=memo(function BackupPanel({studio,showStudio}:Props) {
  const work=studio.workspace
  const ws=useSyncExternalStore(work.subscribe,work.snapshot)
  const [backup,setBackup]=useState<Backup>()
  const [project,setProject]=useState<Inspection>()
  const [message,report]=useState('')
  const [busy,reading]=useState(false)
  const [slot,select]=useState(0)
  const [index,pick]=useState(0)
  const [bankIndex,setBank]=useState(0)
  const [group,setGroup]=useState<Group|'All'>('All')
  const [lookup,indexSounds]=useState<Catalogue>()
  const [progress,update]=useState(0)
  const [category,categorise]=useState('')
  const [format,filterFormat]=useState('')
  const [assignment,filterUse]=useState('')
  const [query,search]=useState('')
  const [source,setSource]=useState<Source>()
  const [name,rename]=useState('')
  const [playing,setPlaying]=useState(false)
  const [player]=useState(()=>new SamplePlayer())
  const playback=useRef(0)
  const session=useRef<Backup>(undefined)
  const lifetime=useRef(0)
  const fileInput=useRef<HTMLInputElement>(null)
  function stop() {
    playback.current++
    player.stop()
    setPlaying(false)
  }
  function forget() {
    stop()
    player.close()
    session.current?.session.close()
    session.current=undefined
    setSource(undefined)
    setBackup(undefined)
    setProject(undefined)
    search('')
    indexSounds(undefined)
    update(0)
    categorise('')
    filterFormat('')
    filterUse('')
    select(0)
    report('')
  }
  useEffect(()=>{
    const off=studio.onAuditionStop(stop)
    return ()=>{
      off()
      lifetime.current++
      playback.current++
      player.close()
      session.current?.session.close()
      session.current=undefined
    }
  },[studio,player])
  async function run(task:()=>Promise<void>) {
    if(busy) return
    reading(true)
    report('')
    try {await task()} catch(e) {
      report(e instanceof DOMException && e.name==='ConstraintError'?'Name already used. Choose another name.':
        String(e)+(session.current?.session.isClosed?' Reopen the backup to retry.':''))
    } finally {reading(false)}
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
  function read(n:number) {
    if(!backup) return
    studio.leaveStudio()
    select(n)
    setSource(undefined)
    setProject(undefined)
    pick(0)
    setBank(0)
    setGroup('All')
    void run(async()=>setProject(inspectProject(await backup.session.request({kind:'project',slot:n}))))
  }
  async function audition(s:Source) {
    const token=playback.current
    setPlaying(true)
    try {
      await player.play(s.sound,false,()=>{if(token===playback.current) setPlaying(false)})
    } catch(error) {setPlaying(false);throw error}
  }
  function choose(id:number,play=false) {
    if(!backup||!id||busy) return
    studio.leaveStudio()
    setSource(undefined)
    const token=playback.current
    void run(async()=>{
      const next=await readSource(backup,id)
      if(session.current!==backup || backup.session.isClosed) return
      setSource(next)
      rename(next.name)
      if(play && token===playback.current) await audition(next)
    })
  }
  function copy(selection:Selection,title:string,action:'kit'|'open'|'house',acceptGates:boolean) {
    if(!backup||!project||busy) return
    studio.leaveStudio()
    const before=work.doc
    void run(async()=>{
      const {doc,files}=await prepareCopy(backup,project,selection,title,acceptGates)
      if(session.current!==backup) return
      if(action==='house') {
        if(!hasFactoryKit(backup,project,slot)) throw Error('The selected project has a different layout.')
        addHouseBeat(doc)
      }
      if(action==='kit') {
        const count=doc.pattern.tracks.length
        await kits.save(makeKit(doc,doc.pattern.name),undefined,files)
        report('Saved “'+doc.pattern.name+'” in Library · '+count+' local pad'+(count===1?'':'s')+'. Current project unchanged.')
        return
      }
      if(!work.snapshot().ready || work.doc!==before) throw Error('Workspace changed. Recheck your selection.')
      await storeFiles(files)
      if(session.current!==backup || backup.session.isClosed) return
      if(work.doc!==before) throw Error('Workspace changed. Your current pattern was kept.')
      studio.leaveStudio()
      doc.prefs={...before.prefs}
      work.replace(doc)
      showStudio(byNote.get(doc.pattern.tracks[0].note)!.group)
    })
  }
  const native=project?.patterns[index]
  const diff=project && native && comparePattern(ws.doc.pattern,project,native)
  const issues=project && native && gridIssues(project,native)
  const bank=banks[bankIndex]
  const categories=backup?[...new Set([...backup.samples.values()].map(s=>family(s.name)))].sort():[]
  const formats=lookup?[...new Set(lookup.formats.values())].sort():[]
  const uses=lookup&&source?lookup.uses.get(source.slot):undefined
  const results=backup && [...backup.samples].filter(([id,s])=>
    (!category||family(s.name)===category) && matches(lookup,id,slot,format,assignment) &&
    (String(id).padStart(3,'0')+' '+s.name).toLowerCase().includes(query.toLowerCase().trim())).sort(([a],[b])=>a-b)
  return <section className="drawer backup" aria-label="Offline backup inspector"
    onKeyDown={e=>{if(e.key!=='Escape') e.stopPropagation()}}>
    <div className="drawer-heading">
      <h3>Backup inspector · experimental</h3>
      <input hidden type="file" accept=".pak,.ppak" ref={fileInput} aria-label="EP backup file"
        onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file) load(file)}}/>
      <button disabled={busy} className="control dark" onClick={()=>fileInput.current?.click()}>Inspect .pak / .ppak</button>
      {backup&&<button className="control" disabled={busy} onClick={forget}>Close backup</button>}
    </div>
    {!backup && <p>Choose an EP-133 archive on this Mac. Inspection stops playback. Nothing is uploaded or sent to the sampler.</p>}
    {backup && <>
      <p><b>{backup.kind} · {backup.model} · {backup.sku} · captured OS {backup.version}</b> · {backup.samples.size} WAV entries · {backup.projects.size} projects</p>
      <p>{backup.kind==='factory'?'Factory archive':backup.kind==='project'?'Project backup':'User backup'}
        {' · '}{backup.generated??'Date unlisted'} · Archive metadata only. Local copies become independent Studio projects.</p>
      <p>Archive only · confirm the EP-133 model. These slots, storage and settings may differ from the connected device.</p>
      <div className="drawer-heading archive-tabs">{[...backup.projects.keys()].sort().map(n=>
        <button key={n} className="control" disabled={busy} aria-pressed={slot===n} onClick={()=>read(n)}>P0{n}</button>)}
      </div>
      <div className="archive-grid">
        <div>
          {project && !project.directoriesOnly ? <>
            <div className="drawer-heading">
              <h3>Pad map</h3>
              <div className="segments">{banks.map((b,i)=><button key={b.group} aria-label={'Backup group '+b.group}
                aria-pressed={bankIndex===i} disabled={busy} onClick={()=>{
                  stop();setBank(i);setSource(undefined);report('')
                  if(group!=='All') setGroup(b.group)
                }}>{b.group}</button>)}</div>
            </div>
            <p>Tap to audition the original locally. Use a low volume.</p>
            <div className="archive-keys">{bank.pads.map(pad=>{
              const id=project.assignments.get(pad.note)?.slot
              const wav=id?backup.samples.get(id):undefined
              return <button key={pad.note} disabled={busy||!wav} aria-pressed={!!wav&&id===source?.slot}
                title={wav?.name} aria-label={address(pad.note)+' · '+(wav?.name??'No WAV')} onClick={()=>choose(id!,true)}>
                <b>{pad.group}{pad.key==='Enter'?' ↵':pad.key==='.'?' .':pad.key}</b><small>{id?String(id).padStart(3,'0'):'—'}</small>
                <span>{wav?.name??(id===undefined?'Unlisted':id?'WAV absent':'Empty')}</span>
              </button>
            })}</div>
          </> : <div className="archive-empty">
            <b>{project?'No files in this project entry':'Browse the captured sounds'}</b>
            <p>{project?'This archive contains folders only for P0'+slot+'. It cannot establish whether a hardware slot is free.':
              'Choose a project to see the pad layout, or search by sample name or number.'}</p>
          </div>}
        </div>
        <div>
          {results && !!backup.samples.size && <>
            <div className="drawer-heading">
              <h3>Sounds · {results.length}</h3>
              <input type="search" aria-label="Search backup sounds" placeholder="Name or slot" value={query}
                onChange={e=>search(e.target.value)}/>
            </div>
            <div className="archive-filters">
              <select aria-label="Estimated category" value={category} onChange={e=>categorise(e.target.value)}>
                <option value="">All categories · by name</option>
                {categories.map(c=><option key={c}>{c}</option>)}
              </select>
              {!lookup?<button className="control" disabled={busy} onClick={()=>void run(async()=>{
                stop()
                try {
                  const result=await catalogue(backup,update)
                  if(session.current===backup) indexSounds(result)
                } finally {update(0)}
              })}>{progress?'Indexing '+progress+' / '+backup.samples.size:'Index formats & pads'}</button>:<>
                <select aria-label="Archive format" value={format} onChange={e=>filterFormat(e.target.value)}>
                  <option value="">All formats</option>
                  {formats.map(f=><option key={f}>{f}</option>)}
                </select>
                <select aria-label="Archive assignment" value={assignment} onChange={e=>filterUse(e.target.value)}>
                  <option value="">All assignments</option>
                  <option value="used">Assigned in archive</option>
                  <option value="unused">No known assignment</option>
                  <option value="here" disabled={!slot}>In selected project</option>
                </select>
              </>}
            </div>
            {!!lookup?.incomplete.length && <p>Incomplete pad data in P0{lookup.incomplete.join(', P0')}. Free slots unknown.</p>}
            <select className="archive-list" aria-label="Inspect backup sound" value={results.some(([id])=>id===source?.slot)?source?.slot:''} disabled={busy}
              onChange={e=>choose(Number(e.target.value))}>
              <option value="" disabled>{results.length?'Inspect sound…':'No matching WAVs'}</option>
              {results.map(([id,s])=><option key={id} value={id}>{String(id).padStart(3,'0')} · {s.name}</option>)}
            </select>
            <div className="archive-screen">
              {source?<><b>{source.slot} · {backup.samples.get(source.slot)?.name} · {source.sound.rate} Hz · {source.sound.channels.length} ch · {source.sound.channels[0].length} frames</b>
                {lookup && <span className="archive-uses">{lookup.formats.get(source.slot)} · {uses?.map(u=>'P0'+u.project+' '+u.pad).join(' / ')||'No known assignment'}</span>}
                <svg viewBox="0 0 320 60" preserveAspectRatio="none" aria-label="Sample peaks">
                  {source.peaks.map((peak,x)=><path key={x} d={'M'+(4*x+2)+' '+(30-peak*29)+'v'+Math.max(1,peak*58)}/>)}
                </svg>
                <button className="control" disabled={busy&&!playing} onClick={()=>{
                  if(playing) stop()
                  else {studio.leaveStudio();void run(()=>audition(source))}
                }}>{playing?'Stop audition':'Audition WAV'}</button></>:
                'Select a WAV to inspect its waveform and save an editable copy.'}
            </div>
            {source && <div className="drawer-heading">
              <input value={name} aria-label="Local sample name" maxLength={64} disabled={busy} onChange={e=>rename(e.target.value)}/>
              <button className="control" disabled={busy||!name.trim()} onClick={()=>void run(async()=>{
                await shelf.save(name.trim(),source.file,original(source.sound))
                report('Saved “'+name.trim()+'” in Samples → Saved copies.')
              })}>Save to Samples</button>
            </div>}
          </>}
          {project && !project.directoriesOnly && <>
            <label className="archive-range">Copy from
              <select aria-label="Copy pad range" value={group} disabled={busy} onChange={e=>setGroup(e.target.value as Group|'All')}>
                <option value="All">All groups</option><option value={bank.group}>Group {bank.group}</option>
              </select>
            </label>
            {bank.group==='A' && hasFactoryKit(backup,project,slot) && <div className="factory-loop">
              <button className="control" disabled={busy||!ws.ready} onClick={()=>copy({group:'A'},'Factory A · House','house',false)}>
                Open house loop
              </button>
              <span>New Studio beat · 126 BPM · Group A<br/>Uses these WAVs and replaces the working grid with Undo.</span>
            </div>}
            <ArchiveCopy key={slot+group} {...{backup,project,slot,copy,busy}} selection={{group}}/>
          </>}
        </div>
      </div>
    </>}
    {busy && <p>Reading local archive…</p>}
    {message && <p className="archive-result" aria-live="polite">{message}</p>}
    {backup && project && !project.directoriesOnly && <>
      <p>{project.bpm?project.bpm+' BPM':'Tempo unlisted'} · {project.assignments.size} pad records · {project.patterns.length} decoded patterns · {project.scenes.length} populated scenes · Song order {project.song.join(' → ')||'unknown'} · {project.unknown.length} opaque members</p>
      {!!project.opaquePatterns.length && <p>Patterns present with undecoded notes · {project.opaquePatterns.map(p=>p.label).join(', ')}</p>}
      <NativeMembers project={project} key={slot}/>
      <details><summary>Pad assignments and scenes</summary>
        <div className="archive-pads">{[...project.assignments].map(([note,p])=>
          <span key={note}>{address(note)} · {p.slot ? p.slot+' '+(backup.samples.get(p.slot)?.name??'unlisted'):'Empty'}</span>)}</div>
        {project.scenes.map(s=><p key={s.number}>Scene {s.number} · A–D {s.patterns.join(' / ')} · {s.meter}</p>)}
      </details>
      {native && diff && <>
        <label>Compare to local Studio project <select aria-label="Backup pattern" value={index} disabled={busy}
          onChange={e=>{pick(Number(e.target.value));report('')}}>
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
        <details><summary>Decoded notes · legacy layout · 96 ticks per beat</summary>
          <div className="archive-pads">{native.notes.map(n=><span key={n.offset}>{address(n.note)} · tick {n.tick} · pitch {n.pitch} · velocity {n.velocity} · length {n.duration} · flag {n.flag} (unknown) · offset {n.offset}</span>)}</div>
        </details>
        <ArchiveCopy key={slot+'-'+index} {...{backup,project,slot,copy,busy}} selection={{pattern:native}}/>
      </>}
    </>}
  </section>
})
