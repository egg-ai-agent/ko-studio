import { memo } from 'react'
import { byNote, noteName } from '../midi/profile.ts'
import type { SessionState } from '../midi/session.ts'

// A 5 x 7 LED matrix, drawn locally to avoid font substitution at small sizes.
const glyphs: Record<string, number[]> = {
  '0': [14,17,19,21,25,17,14], '1': [4,12,4,4,4,4,14], '2': [14,17,1,2,4,8,31],
  '3': [30,1,1,14,1,1,30], '4': [2,6,10,18,31,2,2], '5': [31,16,30,1,1,17,14],
  '6': [6,8,16,30,17,17,14], '7': [31,1,2,4,8,8,8], '8': [14,17,17,14,17,17,14],
  '9': [14,17,17,15,1,2,12], A: [14,17,17,31,17,17,17], B: [30,17,17,30,17,17,30],
  C: [14,17,16,16,16,17,14], D: [30,17,17,17,17,17,30], E: [31,16,16,30,16,16,31],
  F: [31,16,16,30,16,16,16], G: [14,17,16,23,17,17,14], P: [30,17,17,30,16,16,16],
  '-': [0,0,0,31,0,0,0], '#': [10,10,31,10,31,10,10], '.': [0,0,0,0,0,12,12],
  '↵': [0,1,1,5,31,4,0],
}

const Matrix = memo(function Matrix({ text }: { text: string }) {
  return <svg role="img" aria-label={text} className="matrix" viewBox="0 0 216 42">
    {[...text].map((char, index) => glyphs[char]?.map((row, y) =>
      [0,1,2,3,4].map(x => row & (16 >> x) ?
        <circle key={index * 100 + y * 5 + x} cx={index * 36 + x * 6 + 3}
          cy={y * 6 + 3} r="2.53" fill="currentColor" /> : null)))}
  </svg>
})

// Illustrative signal graphic. Only note number and velocity influence its shape.
const Signal = memo(function Signal({ note, level }: { note: number, level: number }) {
  const bars = Array.from({ length: 161 }, (_, i) => {
    const x = i / 160
    const wave = Math.sin(x * (16 + note % 13) + 0.6) + 0.44 * Math.cos(63 * x) + 0.2 * Math.sin(138 * x)
    const envelope = Math.pow(Math.sin(x * Math.PI), 1.55)
    const height = 0.7 + envelope * (4 + level * (Math.abs(wave) * 22 + (i * 13 % 7)))
    return 'M' + (i * 3 + 1) + ' ' + (45 - height) + 'v' + (2 * height)
  })
  return <svg className="signal" viewBox="0 0 482 90" preserveAspectRatio="none"
    aria-hidden="true">
    <path d={bars.join('')} stroke="currentColor" strokeWidth="1.8" />
  </svg>
})

export function Display({ state }: { state: SessionState }) {
  const { lastNote: last, input, output } = state
  const pad = byNote.get(last?.note ?? -1)
  const key = pad?.key === 'Enter' ? '↵' : pad?.key
  const text = last?.note !== undefined
    ? ((pad ? pad.group + key : '  ') + ' ' + noteName(last.note)).slice(0, 6)
    : 'EP-133'
  const status = output.name ? 'MIDI output' : 'Local preview'
  return <div className="display">
    <div className="readout">
      <Matrix text={text} />
      <div className="screen-label">{last
        ? last.flow + ' · N' + last.note + ' · V' + last.velocity + ' · CH' + last.channel
        : status}</div>
    </div>
    <div className="scope" title="Illustration driven by note and velocity. No audio is captured.">
      <Signal key={last?.id} note={last?.note ?? 44} level={(last?.velocity ?? 110) / 127} />
    </div>
    <div className="lights">
      {(['IN', 'OUT'] as const).map((flow, i) => {
        const event = state.history.find(entry => entry.flow === flow)
        const active = i === 0 ? input.name : output.name
        return <div key={flow} className={active ? 'ready' : ''}>
          <i key={event?.id} className={active && event ? 'flash' : ''} />{flow}
        </div>
      })}
    </div>
  </div>
}
