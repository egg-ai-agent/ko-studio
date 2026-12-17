import { useRef, useState, type ReactNode } from 'react'
import { Kits } from './Kits.tsx'
import { pads } from '../midi/profile.ts'
import { parseJson, type Project, type Workspace } from '../sequencer/library.ts'
import { presets, type Pattern } from '../sequencer/pattern.ts'
import type { Studio } from '../sequencer/studio.ts'

export function LabelEdit({label,value,commit}:{label:string,value:string,commit:(s:string)=>void}) {
  const [draft,setDraft] = useState<string>()
  return <input aria-label={label} maxLength={48} value={draft ?? value}
    onChange={e=>setDraft(e.target.value)} onBlur={()=>{
      if (draft?.trim() && draft.trim() !== value) commit(draft.trim())
      setDraft(undefined)
    }} onKeyDown={e=>{
      if(e.key==='Enter') e.currentTarget.blur()
      if(e.key==='Escape') {setDraft(undefined); e.stopPropagation()}
    }}/>
}

export function duplicate(work: Workspace) {
  const pattern = work.doc.pattern
  const base = pattern.name.replace(/ copy( \d+)?$/,'').slice(0,37) + ' copy'
  let title = base
  let n = 2
  while ([...work.snapshot().names,pattern.name].includes(title)) title = base+' '+n++
  work.edit(d => {d.pattern.name = title;d.id=crypto.randomUUID();d.pattern.id=crypto.randomUUID()})
}

export function LibraryPanel({studio}:{studio:Studio}) {
  const work = studio.workspace
  const {doc,names} = work.snapshot()
  const [message,setMessage] = useState('')
  const upload = useRef<HTMLInputElement>(null)
  async function execute(task:()=>Promise<void>, message: string) {
    try { await task(); setMessage(message) }
    catch(e) { setMessage(e instanceof Error ? e.message : 'Storage error') }
  }
  function apply(pattern: Pattern) {
    studio.leaveStudio()
    work.edit(d=>{
      for (const t of pattern.tracks) {
        const original=doc.pattern.tracks.find(old=>old.voice===t.voice)
        if (original) {
          t.note=original.note
          t.instrument=structuredClone(original.instrument)
          t.name=original.name
        }
      }
      // If an incomplete custom kit collides with a default pad, use a free address.
      const used=new Set<number>()
      for(const row of pattern.tracks){
        if(used.has(row.note)) row.note=pads.find(pad=>!used.has(pad.note))!.note
        used.add(row.note)
      }
      d.pattern=pattern
    })
    setMessage('Loaded into Studio. Undo restores the previous pattern.')
  }
  function exportJson() {
    const file = new Blob([JSON.stringify(doc,null,2)],{type:'application/json'})
    const link = document.createElement('a')
    link.href=URL.createObjectURL(file)
    link.download=doc.pattern.name.replace(/[^a-z0-9 -]/gi,'_')+'.ko.json'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),5000)
  }
  async function importFile(file:File) {
    if (file.size > 512000) throw Error('Project exceeds 512 KB.')
    const data:Project = parseJson(await file.text())
    studio.leaveStudio()
    work.replace(data)
  }
  const title = doc.pattern.name
  return <div className="drawer library">
    <div className="drawer-heading">
      <h3>Software patterns · this browser</h3>
      <button className="control dark" onClick={()=>{
        if (!names.includes(title) || confirm('Replace the local snapshot “'+title+'”?'))
          void execute(()=>work.save(),'Saved “'+title+'”')
      }}>Save pattern</button>
      <button className="control" onClick={()=>{duplicate(work);setMessage('Working copy created. Save to add it to the library.')}}>Duplicate</button>
      <button className="control" onClick={()=>{studio.leaveStudio();const d=structuredClone(doc);d.id=crypto.randomUUID();d.pattern.id=crypto.randomUUID();d.pattern.name='Untitled';d.pattern.tracks.forEach(t=>t.steps.fill(null));work.replace(d)}}>New</button>
      <button className="control" onClick={exportJson}>Export JSON</button>
      <input hidden type="file" ref={upload} accept="application/json,.json" aria-label="Project file"
        onChange={event=>{
          const file=event.target.files?.[0]
          event.target.value=''
          if(file) void execute(()=>importFile(file),'Project imported. Undo to restore.')
        }}/>
      <button className="control" onClick={()=>upload.current?.click()}>Import JSON</button>
      <button className="control" onClick={()=>{
        if(confirm('Reset this workspace and undo history? Saved patterns stay in the library.')){
          studio.leaveStudio()
          void execute(()=>work.reset(),'Workspace reset.')
        }
      }}>Reset workspace</button>
    </div>
    <p aria-live="polite">{message || 'Edit the title above to name the working pattern. Save keeps a separate snapshot. Hardware projects are untouched.'}</p>
    {names.map(n=><div className="snapshot" key={n}>
      <strong>{n}</strong>
      <button className="control" onClick={()=>{studio.leaveStudio();void execute(()=>work.load(n),'Loaded “'+n+'”')}}>Load</button>
      <button className="control" onClick={()=>{
        const to=prompt('New name for this saved pattern',n)?.trim()
        if (!to || to===n)return
        if(names.includes(to)||to.length>48) return setMessage('Use a unique name, up to 48 characters.')
        void execute(async()=>{
          await work.rename(n,to)
          if(n===title)work.edit(d=>{d.pattern.name=to})
        },'Renamed snapshot.')
      }}>Rename</button>
      <button className="control" onClick={()=>{
        if(confirm('Delete local snapshot “'+n+'”?'))void execute(()=>work.remove(n),'Deleted snapshot.')
      }}>Delete</button>
    </div>)}
    <Kits studio={studio}/>
    <h3>Rhythm presets</h3>
    <div className="recipes">{presets.map(p=><button key={p.name} onClick={()=>apply(p.create())}>
      <strong>{p.name} <small>{p.create().bpm} BPM</small></strong>{p.description}
    </button>)}</div>
  </div>
}

const exercises = [
  {voice:'Kick',steps:[1,5,9,13],why:'Start each beat with a low thump. This is four-on-the-floor.'},
  {voice:'Clap',steps:[5,13],why:'Mark beats two and four with a sharp clap or snare. This is the backbeat.'},
  {voice:'Open hat',steps:[3,7,11,15],why:'Put a bright, sustained hat halfway between kicks, on each “and”.'},
]

export function Academy({studio,goToFirst}:{studio:Studio,goToFirst:()=>void}) {
  const work=studio.workspace
  const p=work.doc.pattern
  const [lesson,choose]=useState(0)
  const drill=exercises[lesson]
  const row=p.tracks.find(t=>t.voice===drill.voice)
  const correct=row?.steps.slice(0,16).every((h,i)=>!!h===drill.steps.includes(i+1))
  const beat=60000/p.bpm
  function term(title:string,text:ReactNode) {
    return <p><b>{title}</b> {text}</p>
  }
  return <div className="drawer academy">
    <div>
      <h3>Academy · Week 1</h3>
      {term(p.bpm+' BPM', 'means '+p.bpm+' beats each minute. Here one beat lasts '+Math.round(beat)+' ms. Four beats make a bar.')}
      <div className="beat-chart">{[4,8,16].map(n=>
        <div key={n}><span>{'1/'+n}</span>{Array.from({length:n},(_,i)=>
          <i key={i} className={i%(n/4)===0?'down':''} />)}</div>)}</div>
      {term('Count “1 e & a”.','A quarter note spans four steps, an eighth spans two and a sixteenth spans one. Use Click to hear the beats.')}
      {term('Swing','delays alternate steps. 50% is straight. Velocity sets the strength of a hit. Chance is the probability of playing it on each pass.')}
    </div>
    <div>
      <div className="drawer-heading">{exercises.map((d,i)=><button className="control" key={d.voice}
        aria-pressed={lesson===i} onClick={()=>{choose(i);goToFirst()}}>{i+1} · {d.voice}</button>)}</div>
      <p>{drill.why} In bar 1, enable only steps <b>{drill.steps.join(', ')}</b> on the {drill.voice} row.</p>
      <p>Try the physical pads with Keys off. Listen for this sound, note the group and key in the MIDI monitor, then choose that address on the row. Use ▶ to audition and S to solo. Names are your labels.</p>
      {row ? <div className="drawer-heading">
        <button className="control" onClick={()=>void studio.audition(row)}>Audition {drill.voice}</button>
        <button className="control" onClick={()=>{
          if(confirm('Clear bar 1 of this row for practice? You can undo this.')){
            goToFirst()
            work.edit(d=>d.pattern.tracks[p.tracks.indexOf(row)].steps.fill(null,0,16))
          }
        }}>Practice from blank</button>
        <b>{correct?'Grid matched ✓':'Try the listed steps'}</b>
      </div>:<p>Load Classic house from the library to restore this practice row.</p>}
    </div>
  </div>
}
