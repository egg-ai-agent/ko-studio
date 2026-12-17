import { useState } from 'react'
import { noteName } from '../midi/profile.ts'
import { frequency, type Patch } from '../samples/synthesis.ts'

export function Synth({create,busy}:{create:(name:string,patch:Patch)=>void,busy:boolean}) {
  const [patch,set]=useState<Patch>({voice:'Bass',root:33,length:400,character:60})
  const {voice,root,length,character}=patch
  const kick=voice==='Kick'
  const note=noteName(root)
  return <details className="synth">
    <summary>Kick &amp; bass synth</summary>
    <div className="segments">
      {(['Kick','Bass'] as const).map(v=><button key={v} aria-pressed={v===voice}
        onClick={()=>set({...patch,voice:v})}>{v}</button>)}
    </div>
    <label>Root <b>{note} · {frequency(root).toFixed(1)} Hz</b>
      <input aria-label="Synth root" type="range" min={24} max={48} value={root} aria-valuetext={note}
        onChange={e=>set({...patch,root:Number(e.target.value)})}/>
    </label>
    <label>Length <b>{length} ms</b>
      <input aria-label="Synth length" type="range" min={80} max={1500} step={10} value={length}
        onChange={e=>set({...patch,length:Number(e.target.value)})}/>
    </label>
    <label>{kick?'Pitch drop':'Harmonics'} <b>{character}%</b>
      <input aria-label={kick?'Pitch drop':'Harmonics'} type="range" min={0} max={100} value={character}
        onChange={e=>set({...patch,character:Number(e.target.value)})}/>
    </label>
    <button className="control dark" disabled={busy} onClick={()=>create(voice+' '+note,patch)}>Create sound</button>
    <p>{kick?'A bigger pitch drop adds punch.':'Harmonics help bass come through on small speakers.'}
      {' '}Create a new WAV in the editor, then audition and assign it.</p>
  </details>
}
