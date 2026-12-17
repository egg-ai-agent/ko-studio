import { Activity, memo, useEffect, useRef, useState } from 'react'
import { saveRevision, loadRevision, type Revision } from '../samples/assets.ts'
import { assign, updateLinked } from '../sequencer/kits.ts'
import type { Workspace } from '../sequencer/library.ts'
import { pads, byNote } from '../midi/profile.ts'
import { example, examples } from '../samples/examples.ts'
import { original, sameEdit, type Edit } from '../samples/edit.ts'
import { maxBytes, readWave } from '../samples/wave.ts'
import { shelf } from '../samples/shelf.ts'
import { SampleEditor } from './SampleEditor.tsx'
import { Synth } from './Synth.tsx'
import { synthesise } from '../samples/synthesis.ts'
import { Icon } from './Icon.tsx'
import './samples.css'

type Clip = Omit<Awaited<ReturnType<typeof shelf.load>>,'ref'> & {ref?:Revision}
function openFile(name:string,file:ArrayBuffer):Clip {
  const sound = readWave(file)
  return {name,file,sound,edit:original(sound),ref:undefined}
}

export interface EditTarget {note:number,clip:Revision|null,linked:boolean}
interface Props {active:boolean,work:Workspace,target?:EditTarget,back:()=>void}

export const Samples = memo(function Samples({active,work,target,back}:Props) {
  const [note,setNote]=useState(39)
  const [linked,link]=useState(false)
  const lastTarget=useRef<EditTarget>(undefined)
  const [soundId,identify]=useState<string>(()=>crypto.randomUUID())
  const [clip,setClip] = useState(()=>openFile(examples[0],example(examples[0])))
  const [title,setTitle] = useState(clip.name)
  const [names,list] = useState<string[]>([])
  const [busy,setBusy] = useState(false)
  const [message,report] = useState('')
  const [error,warn] = useState('')
  const [drag,highlight] = useState(false)
  const [saved,setSaved] = useState(clip.edit)
  const [edit,setEdit] = useState(clip.edit)
  const [origin,setOrigin] = useState<'example'|'file'|'saved'|'track'|'synth'>('example')
  const [savedName,setSavedName] = useState('')
  const [serial,reset] = useState(0)
  const fileInput = useRef<HTMLInputElement>(null)
  const dirty = !sameEdit(saved,edit)
  const exercise = origin==='example' && clip.name==='Delay test'

  // Keep the warning active even when the user switches back to the sequencer.
  useEffect(()=>{
    if (!dirty) return
    const leave = (event:BeforeUnloadEvent)=>event.preventDefault()
    window.addEventListener('beforeunload',leave)
    return ()=>window.removeEventListener('beforeunload',leave)
  },[dirty])

  async function refresh() {
    try { list(await shelf.names()) }
    catch { warn('Local storage unavailable. You can still edit and export WAV files.') }
  }
  useEffect(()=>{ if (active) void refresh() },[active])
  useEffect(()=>{
    if(!active || !target || lastTarget.current===target) return
    lastTarget.current=target
    setNote(target.note)
    link(target.linked)
    const ref=target.clip
    if(ref) load('track',()=>loadRevision(ref))
  },[active,target])
  async function perform(action:()=>Promise<void>) {
    if (busy) return
    setBusy(true)
    warn('')
    report('')
    try { await action() }
    catch (e) {
      warn(e instanceof DOMException ? e.name === 'ConstraintError' ?
        'Name already saved. Choose another name to keep both copies.' :
        'Local storage or file access failed. Check available space and export a WAV.' :
        e instanceof Error ? e.message : 'Unable to open this sample.')
    } finally { setBusy(false) }
  }
  function load(source:typeof origin,get:()=>Clip|Promise<Clip>) {
    void perform(async()=>{
      const next = await get()
      if (dirty && !confirm('Discard the current unsaved sample edits?')) return
      setClip(next)
      identify(next.ref?.soundId??crypto.randomUUID())
      if(source!=='track') link(false)
      setTitle(next.name)
      setEdit(next.edit)
      setSaved(next.edit)
      setOrigin(source)
      setSavedName(source==='saved' ? next.name : '')
      reset(n=>n+1)
    })
  }
  function importWave(file?:File) {
    if (!file) return
    load('file',async()=>{
      if (file.size > maxBytes) throw Error('Choose a WAV up to 24 MiB.')
      return openFile(file.name.replace(/\.wav$/i,'').slice(0,64),await file.arrayBuffer())
    })
  }
  function save(current:Edit) {
    const name = title.trim()
    void perform(async()=>{
      await shelf.save(name,clip.file,current,soundId)
      setSaved(current)
      setSavedName(name)
      report('Saved “'+name+'” in this browser.')
      await refresh()
    })
  }
  const rows=work.doc.pattern.tracks
  const shared=rows.filter(t=>t.instrument.linked && t.instrument.clip?.soundId===soundId)
  function commit(all:boolean) {
    const pad=byNote.get(note)!
    void perform(async()=>{
      const ref=await saveRevision(title.trim(),clip.file,edit,soundId)
      if(!work.snapshot().ready) throw Error('Wait for the project to finish loading.')
      work.edit(doc=>{
        if(all) updateLinked(doc,ref)
        else assign(doc,note,ref,linked)
      })
      setSaved(edit)
      if(dirty) setSavedName('')
      report(all ? 'Updated '+shared.length+' linked pads.' :
        'Assigned '+ref.name+' to '+pad.group+pad.key+' · '+(linked?'linked':'pinned'))
    })
  }
  return <Activity mode={active ? 'visible' : 'hidden'}>
  <section className={'samples'+(drag?' dropping':'')} aria-label="Sample editor"
    onDragOver={e=>{e.preventDefault();highlight(true)}}
    onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null))highlight(false)}}
    onDrop={e=>{e.preventDefault();highlight(false);importWave(e.dataTransfer.files[0])}}>
    <aside className="shelf">
      <div className="drawer-heading"><h2>Sounds</h2><span>Local</span></div>
      <input hidden type="file" ref={fileInput} accept=".wav,audio/wav" aria-label="Import sample file"
        onChange={e=>{importWave(e.target.files?.[0]);e.target.value=''}}/>
      <button className="control dark import-wave" disabled={busy} onClick={()=>fileInput.current?.click()}>
        + Import WAV</button>
      <p>Or drop a mono or stereo WAV here. Up to 15 s · 24 MiB.</p>
      <Synth busy={busy} create={(name,patch)=>load('synth',()=>openFile(name,synthesise(patch)))}/>
      <h3>Listening examples</h3>
      <div className="sound-list">{examples.map((name,index)=>
        <button key={name} disabled={busy} aria-pressed={origin==='example' && name===clip.name && !savedName}
          onClick={()=>load('example',()=>openFile(name,example(name)))}>
          <span>0{index+1}</span>{name}
        </button>)}</div>
      <h3>Saved copies · {names.length}</h3>
      <div className="sound-list saved">{names.map(name=>
        <div key={name}>
          <button disabled={busy} aria-pressed={name===savedName}
            onClick={()=>load('saved',()=>shelf.load(name))} title={name}>{name}</button>
          <button disabled={busy} aria-label={'Delete copy '+name} onClick={()=>{
            if (confirm('Delete “'+name+'” from this browser? This cannot be undone.'))
              void perform(async()=>{
                await shelf.remove(name)
                if (savedName===name) {
                  setSavedName('')
                  setSaved(original(clip.sound))
                }
                await refresh()
              })
          }}><Icon name="clear" size={15}/></button>
        </div>)}</div>
      {!names.length && <p>Save a copy to keep the source and edits in this browser.</p>}
    </aside>
    <div className="sample-bench" inert={busy}>
      {error && <p role="alert">{error}</p>}
      {message && <p className="saved-message" aria-live="polite">{message}</p>}
      <div className="assign-strip">
        <label>Destination <select aria-label="Assign to pad" value={note} onChange={e=>setNote(Number(e.target.value))}>
          {pads.map(p=><option value={p.note} key={p.note}>{p.group}{p.key} · {rows.find(t=>t.note===p.note)?.name??'New track'}</option>)}
        </select></label>
        <label title="Update together only when you choose Update linked">
          <input type="checkbox" checked={linked} onChange={e=>link(e.target.checked)}/> Link revisions</label>
        <button className="control dark" disabled={!title.trim()||busy} onClick={()=>commit(false)}>Assign</button>
        {!!shared.length && <button className="control" onClick={()=>commit(true)}>Update linked ({shared.length})</button>}
        <button className="control" onClick={back}>Back to Studio</button>
      </div>
      <SampleEditor key={serial} sound={clip.sound} name={title.trim()} edit={edit}
        onChange={next=>{report('');warn('');setEdit(next)}} exercise={exercise}>
        <input value={title} maxLength={64} aria-label="Sample name" onChange={e=>setTitle(e.target.value)}/>
        <span>{dirty?'Unsaved edits':exercise?'Synthetic':'Local only'}</span>
        <button className="control" disabled={!title.trim() || busy} onClick={()=>save(edit)}>Save copy</button>
      </SampleEditor>
    </div>
  </section>
  </Activity>
})
