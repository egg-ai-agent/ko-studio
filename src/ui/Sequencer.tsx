import { useEffect, useRef, useState, useSyncExternalStore, type RefObject } from 'react'
import { byNote, pads } from '../midi/profile.ts'
import { extend, hit, lengthOf, track, voices, type Hit, type Track } from '../sequencer/pattern.ts'
import type { Quantise } from '../sequencer/library.ts'
import type { PadAttack, Studio } from '../sequencer/studio.ts'
import type { Sync } from '../sequencer/timing.ts'
import { Academy, LabelEdit, LibraryPanel } from './Library.tsx'
import { Mixer, RenderPanel, SourceBadge } from './Mixer.tsx'
import { Icon } from './Icon.tsx'
import './sequencer.css'

const count = Array.from({length:16},(_,i)=>i)
const num = (n:number) => String(n).padStart(2,'0')
const modes = {
  notes:'100 · No clock. Auto uses MIDI when connected. Sample plays on the Mac.',
  master:'101 · Clock in. Sends 24 pulses per beat without transport commands. Manually starting a hardware pattern layers its notes. Disable thru (130). Hardware sync unverified.',
  follow:'102 · Clock out. Disable thru (130). Press Studio Play first, then start the hardware on an empty pattern to avoid doubling. First clock = bar 1. Hardware sync unverified.',
}

function Numeric({value,min,max,label,change}:{value:number,min:number,max:number,label:string,change:(n:number)=>void}) {
  const [draft,set]=useState<string>()
  return <input type="number" aria-label={label} value={draft ?? value} min={min} max={max}
    onChange={e=>{
      const v=e.target.valueAsNumber
      set(e.target.value)
      if(Number.isInteger(v)&&v>=min&&v<=max) change(v)
    }} onKeyDown={e=>{if(e.key==='Enter') e.currentTarget.blur()}}
    onBlur={()=>{if(draft && Number.isFinite(Number(draft))) {
      const next=Math.max(min,Math.min(max,Math.round(Number(draft))))
      if(value!==next)change(next)
    } set(undefined)}}/>
}

// Update only the readout and active column as deadlines pass.
function Position({studio,grid,bar,follow,setBar}:{studio:Studio,grid:RefObject<HTMLDivElement|null>,bar:number,follow:boolean,setBar:(n:number)=>void}) {
  const state=studio.snapshot()
  const [text,display]=useState('01.01.01')
  const [clock,status]=useState('')
  const length=lengthOf(studio.workspace.doc.pattern)
  useEffect(()=>{
    let frame=0, previous=-2, updated=-Infinity
    const transport=studio.transport
    const update=(now:number)=>{
      const p=transport.position(length,now)
      const index=transport.running && p.started ? p.index:-1
      if (index!==previous) {
        previous=index
        display(num(p.bar)+'.'+num(p.beat)+'.'+num(p.index%16+1))
        if(index>=0 && follow && bar!==p.bar-1) setBar(p.bar-1)
        grid.current?.querySelectorAll('.current').forEach(node=>node.classList.remove('current'))
        grid.current?.querySelectorAll('[data-step="'+index+'"]').forEach(node=>node.classList.add('current'))
      }
      if(state.sync==='follow' && now-updated>220){
        updated=now
        const f=transport.follower
        status(!transport.running?'Disarmed':f.last===undefined?'Waiting for F8':
          (f.bpm ? f.bpm.toFixed(1)+' BPM · ':'')+f.stability)
      }
      if(transport.running)frame=requestAnimationFrame(update)
    }
    update(performance.now())
    return ()=>cancelAnimationFrame(frame)
  },[studio,state.running,state.sync,bar,follow,setBar,grid,length])
  return <div className="position"><b>{text}</b><small>{state.sync==='follow'?clock:'Bar · Beat · Step'}</small></div>
}

function LastPad({studio}:{studio:Studio}) {
  const [last,show]=useState<PadAttack>()
  useEffect(()=>{
    const flashes=new Map<Element,number>()
    const unsubscribe=studio.onPadAttack(hit=>{
      show(hit)
      const selector='.pad[data-note="'+hit.note+'"], [data-track-note="'+hit.note+'"]'
      for(const node of document.querySelectorAll(selector)) {
        clearTimeout(flashes.get(node))
        node.setAttribute('data-hit','')
        flashes.set(node,window.setTimeout(()=>{
          node.removeAttribute('data-hit')
          flashes.delete(node)
        },360))
      }
    })
    return ()=>{
      unsubscribe()
      for(const [node,id] of flashes) {
        clearTimeout(id)
        node.removeAttribute('data-hit')
      }
    }
  },[studio])
  const pad=last && byNote.get(last.note)
  const t=last?.track
  const sound=t?.instrument.source==='sample'?t.instrument.clip?.name:
    t?.instrument.source==='preview'?t.voice:t?.instrument.source==='midi'?'Hardware':'Auto'
  const status={disabled:'Pad input off',unassigned:'No track assigned',external:'No local trigger',
    triggered:'Local trigger',missing:'Sound unavailable'}
  return <div className="last-pad" aria-live="polite" aria-atomic="true">
    {last ? <><b>Last in · {pad?pad.group+pad.key:'MIDI '+last.note}</b> · CH {num(last.channel)} · velocity {last.velocity}
      {t && <> · {t.name} / {sound}</>} · {pad?status[last.local]:'Outside the standard pad map'}</> : 'MIDI in · tap a pad to check its assignment'}
  </div>
}

function TransportRow({studio,grid,bar,follow,setBar}:Parameters<typeof Position>[0]) {
  const state=studio.snapshot(), work=studio.workspace, {pattern,prefs}=work.doc
  const synced=state.sync==='follow'
  return <>
    <div className="transport">
      <div className="transport-buttons">
        <button title="Play / stop · Space" className="go" aria-label={state.running?'Stop playback':'Play'}
          onClick={studio.toggle}><Icon name={state.running?'pause':'play'} size={21}/></button>
        <button aria-label="Stop" title="Stop and return to bar one" onClick={studio.stop}><i/></button>
        <button aria-label="Restart" title="Restart" onClick={studio.play}>↺</button>
      </div>
      <label className="tempo">BPM{synced?<b>EXT</b>:<Numeric label="Tempo BPM" min={40} max={240} value={pattern.bpm}
        change={n=>work.edit(d=>{d.pattern.bpm=n})}/>}</label>
      <Position {...{studio,grid,bar,follow,setBar}}/>
      <label className="swing">Swing <b>{pattern.swing}%</b>
        <input type="range" min={50} max={70} aria-label="Swing" value={pattern.swing}
          onChange={e=>work.edit(d=>{d.pattern.swing=Number(e.target.value)})}/></label>
      <button className="control" aria-pressed={state.click} onClick={studio.click} title="Local metronome, accented downbeat">Click</button>
      <button className="control arm" aria-pressed={state.armed} onClick={studio.arm}
        title="Record incoming pads to Studio while playing. Connect MIDI input first."
        disabled={!studio.midi.hasInput}>● {state.armed?'Armed':'Arm'}</button>
      <label className="quant">Quantise<select aria-label="Record quantisation" value={prefs.quantise}
        onChange={e=>work.edit(d=>{d.prefs.quantise=Number(e.target.value) as Quantise})}>
        <option value={1}>1/16</option><option value={2}>1/8</option><option value={4}>1/4</option>
      </select></label>
      <button className="control panic" title="Stop and release notes · Esc" onClick={studio.panic}>Panic</button>
    </div>
    <div className="routing-line">
      <strong>{studio.midi.hasOutput?'MIDI · CH '+num(prefs.channel):'MIDI out off'}</strong>
      <select aria-label="Clock source" value={state.sync} onChange={e=>studio.sync(e.target.value as Sync)}>
        <option value="notes">Studio notes only</option>
        <option value="master">Studio master</option>
        <option value="follow">Hardware master</option>
      </select>
      <button className="control" disabled={!studio.midi.hasInput} aria-pressed={state.controller}
        onClick={studio.toggleController}>Pad input</button>
      <span>{modes[state.sync]}</span>
    </div>
    {studio.midi.hasInput && <LastPad studio={studio}/>}
    {state.controller && <p className="notice">Controller on · incoming pads trigger Sample and Preview tracks locally.
      Stop USB monitoring and lower the sampler speaker to avoid doubling. No sounds are loaded on the K.O. II.</p>}
    {(state.message||state.armed) && <p className="notice" aria-live="polite">
      {state.message || 'Recording armed · incoming pad attacks write to this software pattern during playback.'}
    </p>}
  </>
}

function PlaybackReport({studio, running}:{studio:Studio,running:boolean}) {
  const report=useRef<HTMLSpanElement>(null)
  useEffect(()=>{
    function refresh(){
      const {submitted,stack,busy,overdubs,preview}=studio.stats
      if(report.current)report.current.textContent =
        'MIDI attacks '+submitted+' · Largest stack '+stack+' · Late steps '+studio.transport.lateSteps+
        ' · Busy notes '+busy+' · Overdub skips '+overdubs+' · Local hits '+preview
    }
    refresh()
    if(running) {
      const id=window.setInterval(refresh,250)
      return ()=>window.clearInterval(id)
    }
  },[studio,running])
  return <details className="playback-report">
    <summary>Playback diagnostics</summary>
    <span ref={report}/>
    <p>Counts reset on Play. Attacks are submitted messages, including pending ones. Late steps miss the timing window.
      Busy notes already have an owner. Overdub skips prevent an immediate echo.</p>
    <p>Missing a sound? Set chance to 100%, solo the row, then add one row at a time.
      Check pad mute groups and long tails. The K.O. II supports up to 16 mono or 12 stereo voices.
      MIDI delivery alone cannot confirm audible playback.</p>
  </details>
}

export function Sequencer({studio,panel,openSound}:{studio:Studio,routes:string,panel:string,openSound:(t:Track)=>void}) {
  const work=studio.workspace
  const ws=useSyncExternalStore(work.subscribe,work.snapshot)
  const state=useSyncExternalStore(studio.subscribe,studio.snapshot)
  const {pattern:p,prefs}=ws.doc
  const [rendering,toggleRender]=useState(false)
  const [page,setBar]=useState(0)
  const bar=Math.min(page,p.bars-1)
  const [follow,setFollow]=useState(true)
  const [selected,select]=useState([0,0])
  useEffect(()=>{
    setBar(0)
    select([0,0])
  },[ws.doc.id])
  const [row,index]=selected
  const selectedHit=p.tracks[row]?.steps[index]
  const grid=useRef<HTMLDivElement>(null)
  const painting=useRef<{on:boolean,seen:Set<string>,id:number}|null>(null)

  useEffect(()=>{
    const release=()=>{ painting.current=null }
    const edit=(e:KeyboardEvent)=>{
      if(document.querySelector('dialog[open]'))return
      if(e.key==='Escape') {studio.panic();return}
      if(e.target instanceof HTMLSelectElement||e.target instanceof HTMLInputElement||e.repeat)return
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){
        e.preventDefault()
        if(e.shiftKey)work.redo()
        else work.undo()
      } else if(e.code==='Space' && !(e.target instanceof HTMLButtonElement)){
        e.preventDefault()
        studio.toggle()
      }
    }
    window.addEventListener('keydown',edit)
    window.addEventListener('pointerup',release)
    window.addEventListener('pointercancel',release)
    window.addEventListener('blur',release)
    return ()=>{
      window.removeEventListener('keydown',edit)
      window.removeEventListener('pointerup',release)
      window.removeEventListener('pointercancel',release)
      window.removeEventListener('blur',release)
    }
  },[studio,work])

  function paint(r:number,i:number,on:boolean,merge=false) {
    select([r,i])
    work.edit(d=>{d.pattern.tracks[r].steps[i]=on?hit(prefs.velocity):null},merge)
  }
  function inspect(r:number,i:number) {
    if(!p.tracks[r].steps[i]) paint(r,i,true)
    else select([r,i])
  }
  function modifyTrack(r:number,change:(t:Track)=>void){
    work.edit(d=>change(d.pattern.tracks[r]))
  }
  function detail(property:keyof Hit,value:number){
    modifyTrack(row,t=>{ t.steps[index]![property]=value })
  }
  function chooseBar(n:number) {
    setBar(n)
    if(state.running)setFollow(false)
  }
  function add(){
    const pad=pads.find(item=>!p.tracks.some(t=>t.note===item.note))
    if(!pad)return
    if(state.running) studio.stop()
    work.edit(d=>{
      const t=track(pad.note,'Perc')
      t.name=pad.group+' '+pad.key
      d.pattern.tracks.push(t)
    })
    select([p.tracks.length,bar*16])
  }
  function swap(r:number,note:number){
    work.edit(d=>{
      const tracks=d.pattern.tracks
      const other=tracks.find(t=>t.note===note)
      if(other)other.note=tracks[r].note
      tracks[r].note=note
    })
  }
  const first=()=>{setFollow(false);setBar(0)}
  const focusPad = byNote.get(p.tracks[row]?.note)
  return <section className="sequencer" aria-label="Step sequencer">
    <TransportRow {...{studio,grid,bar,follow,setBar}}/>
    <div className="pattern-head">
      <LabelEdit label="Pattern name" value={p.name} commit={name=>work.edit(d=>{d.pattern.name=name})}/>
      <span title="Autosaved in IndexedDB">{ws.saved?'Autosaved':!ws.ready?'Opening…':ws.error?'Check storage':'Saving…'}</span>
      <div className="segments">{[1,2,4].map(n=><button key={n} aria-pressed={p.bars===n}
        onClick={()=>{work.edit(d=>extend(d.pattern,n));setBar(0)}}>{16*n}</button>)}</div>
      <small>Steps</small>
      <button className="control" disabled={!ws.undo} onClick={work.undo}>Undo</button>
      <button className="control" disabled={!ws.redo} onClick={work.redo}>Redo</button>
      <button className="control" onClick={()=>{
        if(confirm('Clear all 64 steps on every Studio track, including hidden bars? Undo is available.')){
          studio.stop()
          work.edit(d=>d.pattern.tracks.forEach(t=>t.steps.fill(null)))
        }
      }}>Reset steps</button>
      <button className="control" aria-pressed={rendering} onClick={()=>toggleRender(!rendering)}>Render</button>
    </div>
    {rendering && <RenderPanel studio={studio}/>}
    {ws.error && <p role="alert">{ws.error}</p>}
    {panel==='Library'&&<LibraryPanel studio={studio}/>}
    {panel==='Academy'&&<Academy studio={studio} goToFirst={first}/>}
    {p.tracks[row] && <Mixer key={p.tracks[row].id} studio={studio} track={p.tracks[row]} openSound={openSound}/>}
    {p.bars>1 && <div className="page-tabs">
      {Array.from({length:p.bars},(_,n)=><button className="control" key={n}
        aria-pressed={bar===n} onClick={()=>chooseBar(n)}>Bar {n+1}</button>)}
      <button className="control" aria-pressed={follow} onClick={()=>setFollow(!follow)}>Follow playhead</button>
    </div>}
    <div className="scroll-grid" ref={grid}>
      <div className="step-row ruler"><div className="track-label">Track / source · pad <span>4/4　1/16</span></div>
        {count.map(i=><b key={i} data-step={bar*16+i}>{num(bar*16+i+1)}</b>)}
      </div>
      {p.tracks.map((t,r)=><div key={r} data-track-note={t.note} className={'step-row'+(t.mute||!t.solo&&p.tracks.some(other=>other.solo)?' muted':'')}>
        <div className="track-label">
          <button className="audition" aria-label={'Audition track '+(r+1)} title={'Audition '+t.name}
            onClick={()=>{select([r,bar*16]);void studio.audition(t)}}><Icon name="play" size={12}/></button>
          <div className="channel-name">
          <LabelEdit label={'Track '+(r+1)+' name'} value={t.name} commit={name=>modifyTrack(r,t=>{t.name=name})}/>
          <button className="source-badge" aria-label={'Mix track '+(r+1)} aria-pressed={row===r}
            onClick={()=>select([r,bar*16])}><SourceBadge studio={studio} t={t}/></button>
          </div>
          <select aria-label={'Pad for track '+(r+1)} title="Standard pad · choosing a used pad swaps assignments"
            value={t.note} onChange={e=>swap(r,Number(e.target.value))}>
            {pads.map(pad=><option value={pad.note} key={pad.note}>{pad.group}{pad.key==='Enter'?'↵':pad.key} ·{pad.note}</option>)}
          </select>
          {(['mute','solo'] as const).map(k=><button key={k} aria-pressed={t[k]} title={k}
            aria-label={k+' track '+(r+1)} onClick={()=>modifyTrack(r,t=>{ t[k]=!t[k] })}>{k==='solo'?'S':'M'}</button>)}
        </div>
        {count.map(col=>{
          const i=bar*16+col
          const h=t.steps[i]
          return <button key={i} className={'step'+(row===r&&index===i?' selected':'')}
            aria-label={t.name+' step '+(i+1)} aria-pressed={!!h} data-step={i}
            title={t.name+' · '+(i+1)+(h?' · '+h.velocity+' velocity · '+h.probability+'% chance · Shift-click to edit':'')}
            onPointerDown={e=>{
              if(e.button!==0)return
              e.preventDefault()
              if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId)
              if(e.shiftKey){inspect(r,i);return}
              painting.current={on:!h,seen:new Set([r+'-'+i]),id:e.pointerId}
              paint(r,i,!h)
            }}
            onPointerEnter={e=>{
              const brush=painting.current
              const key=r+'-'+i
              if(!brush||brush.id!==e.pointerId||!e.buttons||brush.seen.has(key))return
              brush.seen.add(key)
              if(!!h!==brush.on)paint(r,i,brush.on,true)
            }}
            onContextMenu={e=>{e.preventDefault();inspect(r,i)}}
            onClick={e=>{if(!e.detail)paint(r,i,!h)}}>
            {h&&<><i style={{height:h.velocity/127*75+'%'}}/>{h.probability<100&&<small>{h.probability}</small>}</>}
          </button>
        })}
      </div>)}
    </div>
    <div className="inspector">
      <button className="control" disabled={p.tracks.length===48} onClick={add}>+ Track</button>
      {p.tracks[row] && <><strong title={focusPad?.pitch}>{p.tracks[row].name} · {num(index+1)}</strong>
        {selectedHit ? <>
          <label>Velocity <Numeric label="Step velocity" min={1} max={127} value={selectedHit.velocity} change={n=>detail('velocity',n)}/></label>
          <label>Chance <Numeric label="Step probability" min={0} max={100} value={selectedHit.probability} change={n=>detail('probability',n)}/>%</label>
          {selectedHit.ticks!==undefined ? <>
            <label>Local gate <Numeric label="Gate ticks" min={1} max={65535} value={selectedHit.ticks} change={n=>detail('ticks',n)}/> ticks</label>
            <button className="control" onClick={()=>modifyTrack(row,t=>{delete t.steps[index]!.ticks})}>Use {selectedHit.duration}% MIDI gate</button>
          </> : <label>Gate <Numeric label="Step duration" min={5} max={95} value={selectedHit.duration} change={n=>detail('duration',n)}/>%</label>}
        </>:<span>Empty step · Shift-click a hit to edit it</span>}
        {['preview','auto'].includes(p.tracks[row].instrument.source) && <label>Preview <select aria-label="Preview voice" value={p.tracks[row].voice} onChange={e=>
          modifyTrack(row,t=>{t.voice=e.target.value as Track['voice']})}>
          {voices.map(v=><option key={v}>{v}</option>)}</select></label>}
        <button className="control" disabled={p.tracks.length===1} onClick={()=>{
          if(confirm('Remove this Studio track?')){
            work.edit(d=>d.pattern.tracks.splice(row,1))
            select([0,0])
          }
        }}>Remove track</button></>}
    </div>
    <PlaybackReport studio={studio} running={state.running}/>
    <p className="board-help">Drag to paint · Shift-click to edit · M mute · S solo · Click a source to mix. Track names are manual. Selecting an occupied address swaps pads.</p>
  </section>
}
