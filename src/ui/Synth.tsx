import { useState } from 'react'
import { noteName } from '../midi/profile.ts'
import { baseHz, type Patch } from '../samples/synthesis.ts'

export function Synth({create,busy}:{create:(name:string,patch:Patch)=>void,busy:boolean}) {
  const [patch,set]=useState<Patch>({voice:'Bass',root:33,length:400,character:60})
  const {voice,root,length,character}=patch
  const control={Kick:'Pitch drop',Bass:'Harmonics','Hi-hat':'Metal',Perc:'Ring'}[voice]
  const hint={Kick:'A bigger pitch drop adds punch.',Bass:'Harmonics help bass come through on small speakers.',
    'Hi-hat':'Use 100 ms for closed hats or 450 ms for open hats. Metal blends tuned partials into the noise.',
    Perc:'Raise Ring for a sharper strike. Lower the root and lengthen the decay for a low tom.'}[voice]
  const hz=baseHz(voice,root)
  const note=voice==='Hi-hat'?Math.round(hz)+' Hz':noteName(root+(voice==='Perc'?24:0))
  return <details className="synth">
    <summary>Drum &amp; bass synth</summary>
    <div className="segments">
      {(['Kick','Bass','Hi-hat','Perc'] as const).map(v=><button key={v} aria-pressed={v===voice}
        onClick={()=>{if(v!==voice)set({...patch,voice:v,length:{Kick:400,Bass:400,'Hi-hat':120,Perc:240}[v]})}}>{v}</button>)}
    </div>
    <label>{voice==='Hi-hat'?'Metal base':voice==='Perc'?'Body':'Root'} <b>{note}{voice!=='Hi-hat'?' · '+hz.toFixed(1)+' Hz':''}</b>
      <input aria-label="Synth root" type="range" min={24} max={48} value={root} aria-valuetext={note}
        onChange={e=>set({...patch,root:Number(e.target.value)})}/>
    </label>
    <label>Length <b>{length} ms</b>
      <input aria-label="Synth length" type="range" min={80} max={1500} step={10} value={length}
        onChange={e=>set({...patch,length:Number(e.target.value)})}/>
    </label>
    <label>{control} <b>{character}%</b>
      <input aria-label={control} type="range" min={0} max={100} value={character}
        onChange={e=>set({...patch,character:Number(e.target.value)})}/>
    </label>
    <button className="control dark" disabled={busy} onClick={()=>create(voice+' '+note,patch)}>Create sound</button>
    <p>{hint}
      {' '}Create a new WAV in the editor, then audition and assign it.</p>
  </details>
}
