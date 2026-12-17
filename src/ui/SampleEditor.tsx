import { useEffect, useEffectEvent, useMemo, useRef, useState, type ReactNode } from 'react'
import { decibels, normalise, offsetMs, original, render, sameEdit, trim, type Edit } from '../samples/edit.ts'
import { SamplePlayer } from '../samples/player.ts'
import { writeWave, type Sound } from '../samples/wave.ts'
import { Waveform, type Bounds, type Marks } from './Waveform.tsx'
import { Icon } from './Icon.tsx'

interface FieldProps {
  label:string
  unit:string
  value:number|null
  min:number
  max:number
  step?:number
  change:(n:number)=>void
}

function Field({label,unit,value,min,max,step=1,change}:FieldProps) {
  const [draft,set] = useState<string>()
  const shown = value===null ? '' : step === 1 ? value : Number(value.toFixed(2))
  return <label>{label}
    <input type="number" aria-label={label} min={min} max={max} step={step} value={draft ?? shown} placeholder="—"
      onChange={e=>set(e.target.value)} onKeyDown={e=>{
        if (e.key==='Enter') e.currentTarget.blur()
        if (e.key==='Escape') set(undefined)
      }}
      onBlur={()=>{
        if (draft) {
          const n = Math.min(max,Math.max(min,Number(draft)))
          if (Number.isFinite(n) && n !== shown) change(step === 1 ? Math.round(n) : n)
        }
        set(undefined)
      }}/>
    <small>{unit}</small>
  </label>
}

interface Props {
  sound:Sound
  name:string
  edit:Edit
  onChange:(value:Edit)=>void
  exercise:boolean
  children:ReactNode
}

export function SampleEditor({sound,name,edit,onChange,exercise,children}:Props) {
  const [player] = useState(()=>new SamplePlayer())
  const [playing,play] = useState(false)
  const [loop,repeat] = useState(false)
  const [bypass,compare] = useState(false)
  const [measuring,measure] = useState(exercise)
  const [marks,setMarks] = useState<Marks>([null,null])
  const [error,warn] = useState('')
  const [view,zoom] = useState<Bounds>(()=>original(sound))
  const undo = useRef<Edit[]>([]), redo = useRef<Edit[]>([])
  const sliding = useRef(false)
  const result = useMemo(()=>render(sound,edit),[sound,edit])
  const raw = measuring || bypass
  const audition = useMemo(()=>raw ? render(sound,{...original(sound),start:edit.start,end:edit.end}) : result,
    [sound,edit.start,edit.end,result,raw])
  const {rate,channels} = sound
  const length = channels[0].length, frames = edit.end-edit.start
  const clipped = result.peak > 1
  const full = view.start===0 && view.end===length
  const ms = (frame:number)=>frame*1000/rate
  const level = (peak:number)=>peak ? decibels(peak).toFixed(2) : '−∞'

  function stop() { player.stop();play(false) }
  function toggle() {
    if (playing) return stop()
    if (audition.peak > 1) return warn('Reduce the level before auditioning.')
    warn('')
    play(true)
    void player.play(audition,loop,()=>play(false)).catch(()=>{
      play(false)
      warn('Cannot open system audio. Check your output device.')
    })
  }
  function change(next:Edit,merge=false) {
    if (sameEdit(next,edit)) return
    if (!merge) {
      undo.current.push(edit)
      if (undo.current.length>80) undo.current.shift()
    }
    redo.current = []
    apply(next)
  }
  function apply(next:Edit) {
    stop()
    warn('')
    compare(false)
    if (next.start<view.start || next.end>view.end) zoom(original(sound))
    if (next.start!==edit.start || next.end!==edit.end) setMarks([null,null])
    onChange(next)
  }
  function history(back:boolean) {
    const [from,to] = back ? [undo,redo] : [redo,undo]
    const next = from.current.pop()
    if (!next) return
    to.current.push(edit)
    apply(next)
  }
  const key = useEffectEvent((e:KeyboardEvent)=>{
    if (document.querySelector('dialog[open]')) return
    if (e.key==='Escape') stop()
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.repeat) return
    if (!measuring && (e.metaKey || e.ctrlKey) && e.key.toLowerCase()==='z') {
      e.preventDefault()
      history(!e.shiftKey)
    } else if (e.code==='Space' && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault()
      toggle()
    }
  })
  useEffect(()=>{
    const press = (e:KeyboardEvent)=>key(e)
    const hide = () => { if (document.hidden) {player.stop();play(false)} }
    const close = () => {player.close();play(false)}
    window.addEventListener('keydown',press)
    window.addEventListener('pagehide',close)
    document.addEventListener('visibilitychange',hide)
    return ()=>{
      window.removeEventListener('keydown',press)
      window.removeEventListener('pagehide',close)
      document.removeEventListener('visibilitychange',hide)
      close()
    }
  },[player])

  function mark(channel:number,frame:number) {
    warn('')
    setMarks(previous=>channel===0 ? [frame,previous[1]] : [previous[0],frame])
  }
  function detect() {
    const threshold = 10**(-24/20)
    const onset = (data:Float32Array)=>{
      const i = data.subarray(edit.start,edit.end).findIndex(v=>Math.abs(v)>=threshold)
      return i<0 ? null : i+edit.start
    }
    const next:Marks = [onset(channels[0]),onset(channels[1])]
    setMarks(next)
    warn(next.includes(null) ? 'No crossing on one or both channels. Place the markers manually.' : '')
  }
  function download() {
    const blob = new Blob([writeWave(result)],{type:'audio/wav'})
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = name.replace(/[^\p{L}\p{N}._ -]/gu,'_')+'-edit.wav'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),30000)
  }
  const [left,right] = marks
  return <>
    <div className="sample-title">{children}
      <button className="control orange" disabled={clipped || !name || measuring} onClick={download}>Export WAV</button>
    </div>
    <div className="sample-screen">
      <div className="sample-info">
        <b>{channels.length===1?'Mono':'Stereo'} · {rate} Hz</b>
        <span>{raw?'Source':'Edit'} · {frames} frames</span>
        <span className={audition.peak>1?'over':''}>Peak {level(audition.peak)} dBFS</span>
      </div>
      <Waveform {...{sound,result,edit,view,change,measuring,marks,mark,player,playing,raw}}/>
      <div className="transport sample-transport">
        <div className="transport-buttons">
          <button className="go" aria-label={playing?'Stop audition':'Audition sample'} disabled={audition.peak>1}
            onClick={toggle}><Icon name={playing?'pause':'play'} size={20}/></button>
        </div>
        <button className="control" aria-pressed={loop} onClick={()=>{stop();repeat(!loop)}}>Loop</button>
        <div className="position"><b>{ms(frames).toFixed(2)}</b><small>Length · ms</small></div>
        {!measuring && <button className="control" aria-pressed={bypass} title="Hear selection without gain or fades"
          onClick={()=>{stop();compare(!bypass)}}>Bypass FX</button>}
        <button className="control" disabled={full && frames===length} onClick={()=>zoom(full ? edit : original(sound))}>
          {full?'Zoom to trim':'Show all'}</button>
        {channels.length===2 && <button className="control" aria-pressed={measuring}
          onClick={()=>{stop();warn('');compare(false);measure(!measuring)}}>Measure Δ</button>}
      </div>
    </div>
    {error && <p role="alert">{error}</p>}
    {clipped && !measuring && <p role="alert">Edit exceeds 0 dBFS. Reduce gain or normalise to enable export.</p>}
    {measuring ? <div className="measurement">
      <div className="edit-bar">
        <button className="control dark" onClick={detect}>Find onsets</button>
        <strong>{left===null || right===null ? 'Set both markers' :
          (right-left)+' frames · '+offsetMs(rate,left,right).toFixed(3)+' ms'}</strong>
        <button className="control" onClick={()=>{setMarks([null,null]);warn('')}}>Clear markers</button>
      </div>
      <div className="edit-fields">
        {marks.map((value,c)=><Field key={c} label={c?'R return':'L reference'} unit="frame" value={value}
          min={0} max={length-1} change={n=>mark(c,n)}/>)}
      </div>
      <p>{exercise && <b>Synthetic example · expect 15 ms. </b>}Find the first crossing of −24 dBFS in each
        selected channel or click each lane to mark a matching transient. Check the markers by eye.
        The difference measures these two signals. Hardware latency needs an independent recording.</p>
    </div> : <>
      <div className="edit-bar">
        <span>Drag a range or either edge · Time in ms</span>
        <button className="control" disabled={!undo.current.length} onClick={()=>history(true)}>Undo</button>
        <button className="control" disabled={!redo.current.length} onClick={()=>history(false)}>Redo</button>
        <button className="control" onClick={()=>change(original(sound))}>Reset edit</button>
      </div>
      <div className="edit-fields">
        <Field label="Trim in" unit="frame" min={0} max={edit.end-1} value={edit.start}
          change={n=>change(trim(edit,n,edit.end))}/>
        <Field label="Trim out" unit="frame" min={edit.start+1} max={length} value={edit.end}
          change={n=>change(trim(edit,edit.start,n))}/>
        {(['fadeIn','fadeOut'] as const).map((k,i)=>{
          const max = frames-1-(i ? edit.fadeIn : edit.fadeOut)
          return <Field key={k} label={i?'Fade out':'Fade in'} unit="ms" min={0}
            max={ms(max)} step={.1} value={ms(edit[k])}
            change={n=>change({...edit,[k]:Math.round(n*rate/1000)})}/>
        })}
      </div>
      <div className="gain-strip">
        <Field label="Gain" unit="dB" min={-60} max={60} step={.1} value={edit.gain}
          change={gain=>change({...edit,gain})}/>
        <input type="range" aria-label="Edit gain" min={-60} max={60} step={.1} value={edit.gain}
          onPointerDown={()=>{sliding.current=false}} onPointerUp={()=>{sliding.current=false}}
          onKeyDown={()=>{sliding.current=false}}
          onChange={e=>{
            change({...edit,gain:Number(e.target.value)},sliding.current)
            sliding.current=true
          }}/>
        <button className="control dark" onClick={()=>{
          try { change(normalise(edit,result.peak)) }
          catch (e) { warn((e as Error).message) }
        }}>Normalise −1 dBFS</button>
      </div>
    </>}
    <p className="sample-note">Audition uses system output at 15% · USB monitor independent · No MIDI sent
      {bypass && ' · Export always includes the edit'}</p>
    <details className="sample-lesson">
      <summary>Academy · Hear the attack, tail and gain</summary>
      <p>Play House kick, Handclap and Open hat in turn. Listen for a low falling pitch,
        a cluster of short bursts and a bright hiss. Try a 30 ms fade in on the kick to
        soften its initial attack, then a 250 ms fade out to shorten the tail.</p>
      <p>Set gain to −6 dB and play. Turn on Bypass FX and play again. The edited peak
        amplitude is about half at −6 dB with the fades off. Normalise sets the loudest
        sample to −1 dBFS, leaving 1 dB of headroom. Equally high peaks can sound different in loudness.</p>
    </details>
  </>
}
