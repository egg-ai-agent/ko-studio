import { useEffect, useRef, useSyncExternalStore, type KeyboardEvent } from 'react'
import { banks, groups, pads, type Group, type Pad } from '../midi/profile.ts'
import type { Studio } from '../sequencer/studio.ts'
import type { SessionState } from '../midi/session.ts'
import { Icon } from './Icon.tsx'

interface DialProps {
  label: string
  value: number
  max: number
  reset: number
  onChange: (value: number) => void
}

export function Dial({ label, value, max, reset, onChange }: DialProps) {
  const start = useRef({ x: 0, y: 0, value })
  const clamp = (n: number) => onChange(Math.max(1, Math.min(max, n)))
  function keyDown(event: KeyboardEvent) {
    const keys: Record<string, number> = {
      ArrowUp: value + 1, ArrowRight: value + 1, ArrowDown: value - 1, ArrowLeft: value - 1,
      Home: 1, End: max, PageUp: value + 10, PageDown: value - 10,
    }
    if (keys[event.key] !== undefined) {
      event.preventDefault()
      clamp(keys[event.key])
    }
  }

  return <div className="dial" role="slider" tabIndex={0} aria-label={label}
    title={label + ' · Drag vertically or use arrow keys. Double-click to reset.'}
    aria-valuemin={1} aria-valuemax={max} aria-valuenow={value}
    onKeyDown={keyDown} onDoubleClick={() => onChange(reset)}
    onPointerDown={event => {
      if (event.button !== 0 || !event.isPrimary) return
      event.currentTarget.setPointerCapture(event.pointerId)
      start.current = { x: event.clientX, y: event.clientY, value }
    }}
    onPointerMove={event => {
      if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
      const delta = start.current.y - event.clientY + event.clientX - start.current.x
      clamp(start.current.value + Math.round(delta * max / 148))
    }}>
    <div className="dial-face">
      <svg viewBox="0 0 88 88" aria-hidden="true">
        {Array.from({ length: 31 }, (_, i) =>
          <path key={i} d={'M44 1v' + (i % 5 ? 3 : 6)} stroke="currentColor"
            strokeWidth={i % 5 ? 1 : 1.6} transform={'rotate(' + (i * 9 - 135) + ' 44 44)'}/>)}
      </svg>
      <div className="knob"><div style={{transform: 'rotate(' + (-135 + 270 * (value - 1) / (max - 1)) + 'deg)'}} /></div>
    </div>
    <div className="dial-label">{label} <strong>{String(value).padStart(2, '0')}</strong></div>
  </div>
}

interface PadProps {
  group: Group
  setGroup: (group: Group) => void
  session: Studio
  state: SessionState
  channel: number
  velocity: number
  numbers: boolean
  dialogOpen: boolean
}

export function PadGrid({ group, setGroup, session, state, channel, velocity, numbers, dialogOpen }: PadProps) {
  const live=useSyncExternalStore(session.subscribe,session.snapshot)
  const rows=session.workspace.doc.pattern.tracks
  useEffect(() => {
    function down(event: globalThis.KeyboardEvent) {
      if (event.key === 'Escape') session.releaseAll()
      if (dialogOpen || event.ctrlKey || event.altKey || event.metaKey || event.isComposing ||
          event.target instanceof HTMLSelectElement || event.target instanceof HTMLInputElement) return
      const selected = groups.find(g => g === event.key.toUpperCase())
      if (selected) setGroup(selected)
      if (event.key === 'Enter' && event.target instanceof HTMLButtonElement) return
      const pad = pads.find(p => p.group === group && p.key === event.key)
      if (pad) {
        event.preventDefault()
        if (!event.repeat) session.press('key-' + event.code, pad.note, channel, velocity)
      }
    }
    function up(event: globalThis.KeyboardEvent) { session.release('key-' + event.code) }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [group, setGroup, session, channel, velocity, dialogOpen])

  function renderPad(pad: Pad) {
    const { note, key, pitch, group: bank } = pad
    const name = bank + ' ' + key + ' · ' + pitch + ' · MIDI ' + note
    const row=rows.find(t=>t.note===note)
    const sound=row?.instrument.source==='sample'?row.instrument.clip?.name:row?.instrument.source==='preview'?row.voice:undefined
    const held = live.pressed.has(note) || state.pressed.has(note) || state.incoming.has(note)
    const press = (source: string) => session.press(source, note, channel, velocity)
    const focused = 'focused-' + note
    return <button type="button" key={note} className={'pad' + (held ? ' held' : '')}
      title={sound?name+' · '+sound:name} aria-label={name} data-note={note}
      onContextMenu={event => event.preventDefault()}
      onPointerDown={event => {
        if (event.button !== 0) return
        event.preventDefault()
        event.currentTarget.setPointerCapture(event.pointerId)
        press('ptr-' + event.pointerId)
      }}
      onPointerUp={event => session.release('ptr-' + event.pointerId)}
      onPointerCancel={event => session.release('ptr-' + event.pointerId)}
      onLostPointerCapture={event => session.release('ptr-' + event.pointerId)}
      onKeyDown={event => {
        if (event.key === ' ' || event.key === 'Enter') {
          event.preventDefault()
          if (!event.repeat) press(focused)
        }
      }}
      onKeyUp={event => {
        if (event.key === ' ' || event.key === 'Enter') session.release(focused)
      }}
      onBlur={() => session.release(focused)}
      onClick={event => {
        if (event.detail === 0) { // Assistive activation without pointer or key events.
          press(focused)
          session.release(focused)
        }
      }}>
      <span>{key === 'Enter' ? <Icon name="enter" size={22}/> : key === '.' ? '●' : key}</span>
      <small>{sound ?? (numbers ? note : pitch)}</small>
    </button>
  }

  return <div className="banks">
    {banks.map(bank =>
      <section className="bank" key={bank.group} aria-label={'Group ' + bank.group}>
        <button className="bank-heading" aria-pressed={bank.group === group}
          title={'Use keyboard for group ' + bank.group}
          onClick={event => {
            setGroup(bank.group)
            if (event.detail) event.currentTarget.blur()
          }}>
          <b>{bank.group}</b>
          <span>Group {bank.group}</span>
          {bank.group === group && <Icon name="keyboard" size={19}/>}
          <small>{bank.first}–{bank.first + 11}</small>
        </button>
        <div className="keys">{bank.pads.map(renderPad)}</div>
      </section>)}
  </div>
}
