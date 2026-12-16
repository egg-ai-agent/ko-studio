import { memo, useState } from 'react'
import { byNote } from '../midi/profile.ts'
import type { Entry, MidiSession } from '../midi/session.ts'
import { Icon } from './Icon.tsx'

function clock(timestamp: number) {
  const d = new Date(performance.timeOrigin + timestamp)
  return d.toTimeString().slice(0, 8) + '.' + String(d.getMilliseconds()).padStart(3, '0')
}

const Row = memo(function Row({ entry }: { entry: Entry }) {
  const pad = byNote.get(entry.note ?? -1)
  return <div className="row">
    <time>{clock(entry.timestamp)}</time>
    <b className={entry.flow}>{entry.flow}</b>
    <span>{entry.label}</span>
    <span>{entry.channel ?? '—'}</span>
    <span>{pad ? pad.group + ' ' + pad.key : '—'}</span>
    <span>{entry.detail ?? '—'}</span>
    <span>{entry.velocity ?? '—'}</span>
    <span>{entry.bytes}</span>
  </div>
})

export function Monitor({ history, session }: { history: Entry[], session: MidiSession }) {
  const [paused, setPaused] = useState<Entry[] | null>(null)
  const [filter, setFilter] = useState('')
  const [expanded, setExpanded] = useState(true)
  const rows = (paused ?? history).filter(entry =>
    filter === 'clock' ? entry.label === 'Clock' :
      entry.label !== 'Clock' && (filter === 'notes' ? entry.gate : !filter || entry.flow === filter))

  return <section className="monitor" aria-label="MIDI monitor">
    <div className="monitor-tools">
      <h2><Icon name="pulse" size={21} /> MIDI monitor</h2>
      <div className="filter">
        <select value={filter} aria-label="Filter events" onChange={e => setFilter(e.target.value)}>
          <option value="">Events</option>
          <option value="IN">Input</option>
          <option value="OUT">Output</option>
          <option value="SIM">Preview</option>
          <option value="clock">Clock only</option>
          <option value="notes">Notes only</option>
        </select><Icon name="down" size={14}/>
      </div>
      <button aria-label={paused ? 'Resume' : 'Pause'} aria-pressed={!!paused}
        title={paused ? 'Show live events' : 'Freeze the display only'}
        onClick={() => setPaused(paused ? null : history)}>
        <Icon name={paused ? 'play' : 'pause'} size={15}/><span>{paused ? 'Resume' : 'Pause'}</span>
      </button>
      <button aria-label="Clear" title="Clear events" onClick={() => {
        session.clear()
        if (paused) setPaused([])
      }}><Icon name="clear" size={16}/><span>Clear</span></button>
      <button className={'collapse' + (expanded ? '' : ' closed')}
        aria-label="Toggle monitor" aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}><Icon name="down"/></button>
    </div>
    {expanded && <div className="log" role="region" aria-label="Event log" tabIndex={0}>
      <div className="row columns">
        <span>Time</span><span>I/O</span><span>Message</span><span>Ch</span>
        <span>Pad</span><span>Note / Value</span><span>Vel</span><span>Hex</span>
      </div>
      {rows.length === 0
        ? <div className="waiting">{paused ? 'Monitor paused' : filter ? 'No matching events' : 'Waiting for MIDI events'}</div>
        : rows.map(entry => <Row key={entry.id} entry={entry} />)}
    </div>}
  </section>
}
