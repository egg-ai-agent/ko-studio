import { useEffect, useRef, useState } from 'react'
import { bounce } from '../audio/bounce.ts'
import { dryTone, route, type Tone, type Instrument, type Source } from '../sequencer/instrument.ts'
import type { Track } from '../sequencer/pattern.ts'
import type { Studio } from '../sequencer/studio.ts'
import { byNote } from '../midi/profile.ts'

export function download(file:Blob,name:string) {
  const link=document.createElement('a')
  link.download=name.replace(/[^\p{L}\p{N}._ -]/gu,'_')
  link.href=URL.createObjectURL(file)
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}

function Meter({studio}:{studio:Studio}) {
  const bar=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    const data=new Float32Array(2048)
    const id=setInterval(()=>{
      const node=bar.current
      if(!node) return
      const meter=studio.local.meter
      let peak=0
      if(meter) {
        meter.getFloatTimeDomainData(data)
        for(const v of data) peak=Math.max(peak,Math.abs(v))
      }
      node.style.setProperty('--mix-peak',Math.max(0,Math.min(100,100+40*Math.log10(peak)))+'%')
      if(peak>=1) node.classList.add('overload')
    },40)
    return ()=>clearInterval(id)
  },[studio])
  return <button className="mix-level" title="Local mix · reset peak warning"
    onClick={()=>bar.current?.classList.remove('overload')}>Local<div ref={bar}/></button>
}

const controls=[
  ['level','Level',-60,6,'dB'],['pan','Pan',-100,100,''],['tune','Tune',-24,24,'st'],
  ['attack','Attack',0,1000,'ms'],['release','Release',0,3000,'ms'],['choke','Choke',0,8,''],
] as const

export function SourceBadge({studio,t}:{studio:Studio,t:Track}) {
  const i=t.instrument
  const local=i.source==='sample' && i.clip
  const data=local ? studio.local.bank.sample(local) : undefined
  return <>
    {data && <svg viewBox="0 0 48 18" width="46" height="18" aria-hidden="true">
      {data.peaks.map((peak,x)=><path key={x} d={'M'+x+' '+(9-peak*9)+'v'+Math.max(.5,peak*18)} stroke="currentColor"/>)}
    </svg>}
    <span>{local ? (studio.local.bank.issue(local)?'Missing · ':'')+local.name :
      i.source==='midi'?'Hardware MIDI':i.source==='preview'?'Preview · '+t.voice:
        studio.midi.hasOutput?'Auto · MIDI':'Auto · '+t.voice}</span>
  </>
}

function ToneControls({tone=dryTone,update}:{tone?:Tone,update:(tone:Tone,merge?:boolean)=>void}) {
  const drag=useRef(false)
  const active=tone.filter!=='off'||tone.drive>0
  return <details className="tone">
    <summary>Filter &amp; drive <b>{tone.bypass?'Bypassed':active?
      [tone.filter==='off'?'':(tone.filter==='lowpass'?'LP ':'HP ')+tone.cutoff+' Hz',tone.drive?tone.drive+' dB drive':''].filter(Boolean).join(' · '):'Off'}</b></summary>
    <div className="strip-dials">
      <select aria-label="Track filter" value={tone.filter} onChange={e=>update({...tone,filter:e.target.value as Tone['filter']})}>
        <option value="off">Filter off</option>
        <option value="lowpass">Low-pass</option>
        <option value="highpass">High-pass</option>
      </select>
      {(['cutoff','resonance','drive'] as const).map(key=>{
        const label={cutoff:'Cutoff',resonance:'Resonance',drive:'Drive'}[key]
        const cutoff=key==='cutoff'
        const text=tone[key]+(cutoff?' Hz':' dB')
        return <label key={key}>{label}<b>{text}</b>
          <input type="range" aria-label={'Track '+label} aria-valuetext={text} min={0}
            disabled={key!=='drive'&&tone.filter==='off'}
            max={cutoff?1000:key==='drive'?24:12}
            value={cutoff?Math.round(Math.log10(tone.cutoff/20)*1000/3):tone[key]}
            onPointerDown={()=>{drag.current=false}} onPointerUp={()=>{drag.current=false}}
            onKeyDown={()=>{drag.current=false}}
            onChange={e=>{
              const value=Number(e.target.value)
              update({...tone,[key]:cutoff?Math.round(20*10**(value*3/1000)):value},drag.current)
              drag.current=true
            }}/>
        </label>
      })}
      <button className="control" aria-pressed={tone.bypass} disabled={!active&&!tone.bypass}
        onClick={()=>update({...tone,bypass:!tone.bypass})}>Bypass</button>
    </div>
    <p>Low-pass softens highs. High-pass cuts lows. Drive adds harmonics and can raise the level. Changes start on the next scheduled hit.</p>
  </details>
}

interface Props {studio:Studio,track:Track,openSound:(t:Track)=>void}
export function Mixer({studio,track:t,openSound}:Props) {
  const i=t.instrument
  const pad=byNote.get(t.note)!
  const bank=studio.local.bank
  const data=i.clip && bank.sample(i.clip)
  const local=route(i,studio.midi.hasOutput)!=='midi'
  const message=i.source==='sample' && i.clip && bank.issue(i.clip)
  function change(patch:Partial<Instrument>,merge=false) {
    if(patch.source) studio.leaveStudio()
    studio.workspace.edit(doc=>Object.assign(doc.pattern.tracks.find(row=>row.id===t.id)!.instrument,patch),merge)
  }
  const drag=useRef(false)
  return <section className="channel-strip" aria-label="Track mixer">
    <div className="channel-head">
      <strong>{pad.group}{pad.key} · {t.name}</strong>
      <select aria-label="Track source" value={i.source} onChange={e=>change({source:e.target.value as Source})}>
        <option value="sample" disabled={!i.clip}>Sample</option>
        <option value="midi">Hardware MIDI</option>
        <option value="auto">Auto · MIDI / preview</option>
        <option value="preview">Preview only</option>
      </select>
      <button className="control" onClick={()=>openSound(t)}>{i.clip?'Edit sound':'Assign sound'}</button>
      <span>{i.clip && <>{i.clip.name} · {i.linked?'Linked':'Pinned'} · {i.clip.revision.slice(0,6)}
        {data && ' · '+data.buffer.numberOfChannels+' ch · '+data.buffer.sampleRate+' Hz · '+Math.round(data.buffer.duration*1000)+' ms'}</>}</span>
      <Meter studio={studio}/>
    </div>
    {message && <p role="alert">{message}</p>}
    {local ? <><div className="strip-dials">
      {controls.map(([key,label,min,max,unit])=><label key={key} title={key==='tune'?'Playback rate in semitones, duration changes':key==='choke'?'0 is off. Matching groups cut each other off.':label}>
        {label}<b>{key==='choke'&&!i[key]?'Off':i[key]+unit}</b>
        <input type="range" aria-label={'Track '+label} min={min} max={max} value={i[key]}
          onPointerDown={()=>{drag.current=false}} onPointerUp={()=>{drag.current=false}}
          onKeyDown={()=>{drag.current=false}}
          onChange={e=>{change({[key]:Number(e.target.value)},drag.current);drag.current=true}}/>
      </label>)}
      <button className="control" aria-pressed={i.gated} title="One shot plays to the end. Gate follows note duration."
        onClick={()=>change({gated:!i.gated})}>{i.gated?'Gated':'One shot'}</button>
    </div>
    <ToneControls tone={i.tone} update={(tone,merge)=>change({tone},merge)}/></> : <p>Hardware destination · channel {studio.workspace.doc.prefs.channel}, note {t.note}. Level, pan and tuning are set on the device.</p>}
  </section>
}

export function RenderPanel({studio}:{studio:Studio}) {
  const work=studio.workspace
  const [tail,setTail]=useState(false)
  const [message,setMessage]=useState('')
  const [busy,setBusy]=useState(false)
  async function run(){
    const doc=work.doc
    studio.stop()
    setBusy(true)
    try {
      const {file,peak,length}=await bounce(doc,studio.midi.hasOutput,tail)
      download(new Blob([file],{type:'audio/wav'}),doc.pattern.name+'-mix.wav')
      setMessage(length+' frames · peak '+(20*Math.log10(peak)).toFixed(2)+' dBFS')
    } catch(error) { setMessage(String(error)) }
    finally { setBusy(false) }
  }
  return <div className="drawer">
    <div className="drawer-heading">
      <h3>Stereo render · 48 kHz / 16 bit</h3>
      <label>Chance seed <input type="number" min={0} max={2147483647} value={work.doc.seed}
        onChange={e=>{
          const n=e.target.valueAsNumber
          if(Number.isInteger(n)&&n>=0&&n<=2147483647) work.edit(d=>{d.seed=n})
        }}/></label>
      <label><input type="checkbox" checked={tail} onChange={e=>setTail(e.target.checked)}/> Add 2 s tail</label>
      <button className="control dark" disabled={busy} onClick={run}>{busy?'Rendering…':'Render stereo WAV'}</button>
    </div>
    <p>One pass at project BPM with the same chance seed as a fresh Play. Mute or reassign hardware rows first.
      Auto renders preview drums only when MIDI output is off. USB monitor and click are excluded.</p>
    {message && <p aria-live="polite">{message}</p>}
  </div>
}
