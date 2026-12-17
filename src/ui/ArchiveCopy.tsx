import { useState } from 'react'
import { address, planCopy, type Backup, type Inspection, type Selection } from '../device/local-copy.ts'

interface Props {
  backup:Backup
  project:Inspection
  slot:number
  selection:Selection
  busy:boolean
  copy:(selection:Selection,title:string,action:'kit'|'open',acceptGates:boolean)=>void
}

export function ArchiveCopy({backup,project,slot,selection,busy,copy}:Props) {
  const native='pattern' in selection?selection.pattern:undefined
  const suffix='group' in selection?selection.group:native!.group+native!.number
  const [name,rename]=useState('EP P0'+slot+' · '+suffix)
  const [ack,accept]=useState(false)
  const [exact,setExact]=useState(false)
  const chosen=native?{pattern:native,keepTicks:exact}:selection
  const plan=planCopy(backup,project,chosen)
  const blocked=busy || !!plan.issues.length || !name.trim() || !!plan.changes.length&&!ack
  return <div className="archive-copy">
    <b>{native?'Copy one pattern':'Copy pad assignments'}</b>
    <span>{plan.rows.length} pads · {plan.slots} WAV slots · {(plan.bytes/1048576).toFixed(2)} MiB</span>
    <p>{native?'One group on a straight grid. Timing, velocity and gate only. Other groups, scene order and event flags stay in the archive.':
      'Assigned pads only. Open a fresh one-bar grid at 126 BPM or save a reusable kit without changing your pattern.'}
      {' '}Uses original WAVs and Studio defaults. Hardware sound edits, playback modes and effects are excluded.</p>
    {plan.issues.length>0 ? <p className="copy-blocked">Unavailable · {plan.issues.join(' · ')}</p> : <>
      {native && <label><input type="checkbox" checked={exact} disabled={busy} onChange={e=>{setExact(e.target.checked);accept(false)}}/>
        Keep original note durations · local gates at 96 ticks per beat. Switching to MIDI uses bounded percentages.</label>}
      {!!plan.changes.length && <>
        <details open>
          <summary>Review {plan.changes.length} gate changes</summary>
          <div className="archive-pads">{plan.changes.map(c=><span key={c.note+'-'+c.tick}>
            {address(c.note)} · tick {c.tick} · {c.from} ticks → {c.to}% ({(c.to*.24).toFixed(2)} ticks)
          </span>)}</div>
        </details>
        <label><input type="checkbox" checked={ack} disabled={busy} onChange={e=>accept(e.target.checked)}/> Accept rounded or shortened gates</label>
      </>}
      <div className="drawer-heading">
        <input aria-label={native?'Local pattern name':'Local kit name'} value={name} maxLength={48} disabled={busy}
          onChange={e=>rename(e.target.value)}/>
        {!native && <button className="control" disabled={blocked} onClick={()=>copy(selection,name,'kit',ack)}>Save local kit</button>}
        <button className="control dark" disabled={blocked} onClick={()=>copy(chosen,name,'open',ack)}>
          {native?'Open pattern in Studio':'Open blank grid'}
        </button>
      </div>
      <small>Opening replaces the working project. Save first to keep it across reloads. Undo restores it in this session.</small>
    </>}
  </div>
}
