import { useEffect, useEffectEvent, useRef, type PointerEvent } from 'react'
import { trim, type Edit } from '../samples/edit.ts'
import type { SamplePlayer } from '../samples/player.ts'
import type { Sound } from '../samples/wave.ts'

export type Marks = [number|null,number|null]
export type Bounds = {start:number,end:number}

interface WaveProps {
  sound:Sound
  result:Sound
  edit:Edit
  view:Bounds
  change:(edit:Edit,merge?:boolean)=>void
  measuring:boolean
  marks:Marks
  mark:(channel:number,frame:number)=>void
  player:SamplePlayer
  playing:boolean
  raw:boolean
}

function draw(canvas:HTMLCanvasElement, source:Sound, result:Sound, edit:Edit, view:Bounds, raw:boolean) {
  const width = canvas.clientWidth, height = canvas.clientHeight
  if (!width || !height) return
  const scale = window.devicePixelRatio
  if (canvas.width !== Math.round(width*scale)) canvas.width = Math.round(width*scale)
  if (canvas.height !== Math.round(height*scale)) canvas.height = Math.round(height*scale)
  const ctx = canvas.getContext('2d')!
  ctx.setTransform(scale,0,0,scale,0,0)
  ctx.clearRect(0,0,width,height)
  const span = view.end-view.start, lane = height/source.channels.length
  const x = (frame:number) => width*(frame-view.start)/span
  ctx.fillStyle = '#323530'
  ctx.fillRect(x(edit.start),0,x(edit.end)-x(edit.start),height)
  ctx.fillStyle = '#ffffff14'
  for (let i=1; i<32; i++) ctx.fillRect(Math.round(width*i/32),0,i%4 ? .5 : 1,height)

  source.channels.forEach((input,c)=>{
    const centre = lane*(.5+c)
    const amp = lane*.45
    ctx.fillStyle = '#ffffff38'
    ctx.fillRect(0,centre,width,1)
    if (c) ctx.fillRect(0,lane,width,1)
    const output = result.channels[c]
    // Include both extrema of every column so a single-frame transient survives zoom-out.
    for (let px=0; px<width; px++) {
      const from = view.start+Math.floor(px*span/width)
      const to = view.start+Math.ceil((px+1)*span/width)
      const active = from < edit.end && to > edit.start
      let min = Infinity, max = -Infinity
      for (let frame=from; frame<to; frame++) {
        const selected = frame >= edit.start && frame < edit.end
        if (active && !selected) continue
        const value = raw || !selected ? input[frame] : output[frame-edit.start]
        min = Math.min(min,value)
        max = Math.max(max,value)
      }
      ctx.fillStyle = !active ? '#74766e' : min < -1 || max > 1 ? '#ff5634' : '#ff874f'
      const top = Math.max(-1,Math.min(1,max)), bottom = Math.max(-1,Math.min(1,min))
      ctx.fillRect(px,centre-top*amp,1,Math.max(1,(top-bottom)*amp))
    }
  })
  if (!raw && (edit.fadeIn || edit.fadeOut)) {
    ctx.strokeStyle = '#ffe5c5'
    ctx.lineWidth = 1.4
    ctx.beginPath()
    ctx.moveTo(x(edit.start),height)
    ctx.lineTo(x(edit.start+edit.fadeIn),2)
    ctx.lineTo(x(edit.end-edit.fadeOut),2)
    ctx.lineTo(x(edit.end),height)
    ctx.stroke()
  }
}

export function Waveform({sound,result,edit,view,change,measuring,marks,mark,player,playing,raw}:WaveProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const cursor = useRef<HTMLDivElement>(null)
  const drag = useRef<{anchor:number,source:Edit,move:'start'|'end'|'range'|number,merged:boolean} | null>(null)
  const {start,end} = view
  const percent = (frame:number) => 100*(frame-start)/(end-start)+'%'
  const resize = useEffectEvent(()=>draw(canvas.current!,sound,result,edit,view,raw))
  useEffect(()=>{
    const observer = new ResizeObserver(()=>resize())
    observer.observe(canvas.current!)
    return ()=>observer.disconnect()
  },[])
  useEffect(()=>{
    draw(canvas.current!,sound,result,edit,view,raw)
  },[sound,result,edit,view,raw])

  useEffect(()=>{
    if (!playing) return
    let frame = 0
    function update() {
      if (cursor.current) cursor.current.style.left = 100*(edit.start+player.position()-start)/(end-start)+'%'
      frame = requestAnimationFrame(update)
    }
    update()
    return ()=>cancelAnimationFrame(frame)
  },[playing,player,edit.start,start,end])

  function position(e:PointerEvent) {
    const rect = e.currentTarget.getBoundingClientRect()
    return Math.min(end,Math.max(start,Math.round(start+(e.clientX-rect.left)*(end-start)/rect.width)))
  }

  function begin(e:PointerEvent<HTMLCanvasElement>) {
    if (e.button !== 0 || !e.isPrimary) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const rect = e.currentTarget.getBoundingClientRect()
    const frame = position(e)
    const a = Math.abs(edit.start-frame), b = Math.abs(edit.end-frame)
    const channel = e.clientY-rect.top < rect.height/2 ? 0 : 1
    const near = Math.min(a,b)*rect.width/(end-start) < 16
    const move = measuring ? channel : near ? (a <= b ? 'start' : 'end') : 'range'
    drag.current = {anchor:frame,source:edit,move,merged:false}
    if (measuring) mark(channel,Math.min(end-1,frame))
  }

  function move(e:PointerEvent<HTMLCanvasElement>) {
    const d = drag.current
    if (!d || !e.currentTarget.hasPointerCapture(e.pointerId)) return
    const frame = position(e)
    if (typeof d.move === 'number') return mark(d.move,Math.min(end-1,frame))
    if (d.move === 'range' && frame === d.anchor) return
    const a = d.move === 'start' ? Math.min(frame,d.source.end-1) :
      d.move === 'end' ? d.source.start : Math.min(frame,d.anchor)
    const b = d.move === 'end' ? Math.max(frame,d.source.start+1) :
      d.move === 'start' ? d.source.end : Math.max(frame,d.anchor)
    if (edit.start === a && edit.end === b) return
    change(trim(d.source,a,b),d.merged)
    d.merged = true
  }

  return <div className="sample-scope">
    <div className="time-axis">{Array.from({length:9},(_,i)=>
      <span key={i} style={{left:i*12.5+'%'}}>{((start+(end-start)*i/8)*1000/sound.rate).toFixed(end-start < sound.rate/10 ? 2 : 1)}</span>)}</div>
    <div className="wave-trace">
      <canvas ref={canvas} aria-label="Waveform in milliseconds" onPointerDown={begin} onPointerMove={move}
        onLostPointerCapture={()=>{drag.current=null}}/>
      {sound.channels.length === 2 && <><small>L</small><small>R</small></>}
      {!measuring && <>
        <div className="boundary" style={{left:percent(edit.start)}}><b>IN</b></div>
        <div className="boundary end" style={{left:percent(edit.end)}}><b>OUT</b></div>
      </>}
      {measuring && marks.map((frame,c)=>frame !== null &&
        <div key={c} className="onset" style={{left:percent(frame),top:c*50+'%'}}/>)}
      {playing && <div className="play-line" ref={cursor}/>}
    </div>
  </div>
}
