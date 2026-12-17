import { useState } from 'react'
import type { Inventory } from '../device/inventory.ts'
import { banks, byNote } from '../midi/profile.ts'

const number = (n: number) => n.toLocaleString('en-GB')
const label = (n: number) => String(n).padStart(3, '0')
const megabytes = (n: number) => (n / 1000000).toFixed(2) + ' MB'
const count = (n: number, noun: string) => n + ' ' + noun + (n === 1 ? '' : 's')
function address(note: number) {
  const pad = byNote.get(note)!
  return pad.group + (pad.key === 'Enter' ? ' ↵' : pad.key === '.' ? ' .' : pad.key)
}

interface Props {
  data: Inventory
  time: string
  close: () => void
}

// A captured view only. No transport, player, library or device handle.
export function InventoryPanel({ data, time, close }: Props) {
  const [projectID, selectProject] = useState(data.active)
  const [group, selectGroup] = useState(0)
  const [search, filter] = useState('')
  const [slot, selectSound] = useState(0)
  const [note, selectPad] = useState<number>()
  const project = data.projects.find(p => p.slot === projectID)!
  const sound = data.sounds.get(slot)
  const pad = note === undefined ? undefined : project.pads.get(note)
  const sounds = [...data.sounds.values()]
  const query = search.trim().toLowerCase()
  const results = sounds.filter(s => (label(s.slot) + ' ' + s.name).toLowerCase().includes(query))
  const used = data.capacity - data.free
  const assignments = slot ? data.projects.flatMap(p => [...p.pads].filter(([, item]) => item.slot === slot)
    .map(([key]) => ({ project: p.slot, key }))) : []

  function inspect(position: number, key: number) {
    const selected = data.projects.find(p => p.slot === position)!
    selectProject(position)
    selectGroup(banks.findIndex(b => b.group === byNote.get(key)?.group))
    selectPad(key)
    selectSound(selected.pads.get(key)!.slot)
    filter('')
  }

  return <section className="drawer inventory" aria-label="Sampler inventory"
    onKeyDown={event => { if (event.key !== 'Escape') event.stopPropagation() }}>
    <div className="drawer-heading">
      <h3>Sampler snapshot · {time}</h3>
      <span>Read only · Cleared when you leave Device</span>
      <button className="control" onClick={close}>Clear snapshot</button>
    </div>
    <div className="inventory-metrics">
      <div><span>Sample storage</span><b>{megabytes(data.free)} free</b>
        <meter aria-label="Sample storage used" max={data.capacity} value={used}/>
        <small>{megabytes(used)} used of {megabytes(data.capacity)}</small>
      </div>
      <div><span>Sound slots</span><b>{sounds.length} listed</b>
        <small>{sounds.filter(s => s.channels === 1).length} mono · {sounds.filter(s => s.channels === 2).length} stereo</small>
      </div>
      <div><span>Native projects</span><b>{data.projects.length} listed</b>
        <small>P0{data.active} active at capture</small>
      </div>
    </div>
    <details><summary>Storage in bytes</summary>
      <p>{number(data.capacity)} capacity · {number(used)} used · {number(data.free)} free.
        Listed sounds total {number(sounds.reduce((sum, s) => sum + s.bytes, 0))} bytes.
        The sampler reports free space separately. MB uses 1,000,000 bytes.</p>
    </details>
    <div className="inventory-tabs" role="group" aria-label="Captured projects">
      {data.projects.map(p => <button className="control" key={p.slot} aria-pressed={projectID === p.slot}
        onClick={() => { selectProject(p.slot); selectPad(undefined); selectGroup(0) }}>
        P0{p.slot}<small>{p.assigned}/48</small>
      </button>)}
    </div>
    <div className="archive-grid">
      <div>
        <div className="drawer-heading">
          <h3>P0{projectID} · Pads</h3>
          <div className="segments">{banks.map((b, i) => <button key={b.group} aria-label={'Inventory group ' + b.group}
            aria-pressed={i === group} onClick={() => { selectGroup(i); selectPad(undefined) }}>{b.group}</button>)}</div>
        </div>
        <p>{project.assigned} assigned · {count(project.matched, 'matching record')} · {48 - project.matched - project.conflicts} metadata only</p>
        {!!project.conflicts && <p className="inventory-warning">{count(project.conflicts, 'conflict')}. Pads show live metadata. Select a pad to compare.</p>}
        <div className="archive-keys">{banks[group].pads.map(key => {
          const item = project.pads.get(key.note)!
          const mismatch = item.stored !== undefined && item.stored !== item.slot
          const name = item.slot ? data.sounds.get(item.slot)?.name || 'Unlisted sound' : 'Unassigned'
          return <button key={key.note} aria-pressed={note === key.note} data-linked={!!slot && slot === item.slot}
            onClick={() => inspect(projectID, key.note)}>
            <b>{address(key.note)}</b><small>{mismatch && '⚠ '}{item.slot ? label(item.slot) : '—'}</small>
            <span>{name}</span>
          </button>
        })}</div>
        <p aria-live="polite">{pad && note !== undefined ?
          address(note) + ' · Live slot ' + label(pad.slot) + (pad.stored === undefined ?
            ' · No project pad record' : ' · Project slot ' + label(pad.stored)) :
          'Select a pad to inspect its sound. This does not trigger playback.'}</p>
      </div>
      <div>
        <div className="drawer-heading"><h3>Sample inventory</h3><span>{results.length} / {sounds.length}</span></div>
        <input type="search" placeholder="Find a sound by slot or name" aria-label="Search sampler sounds"
          value={search} onChange={e => { filter(e.target.value); selectPad(undefined); selectSound(0) }}/>
        <select size={6} value={sound ? slot : ''} aria-label="Sampler sounds" className="archive-list"
          onChange={e => { selectSound(Number(e.target.value)); selectPad(undefined) }}>
          {!results.length && <option disabled value="">No matching sounds</option>}
          {results.map(s => <option value={s.slot} key={s.slot}>{label(s.slot)} · {s.name || 'Unnamed'}</option>)}
        </select>
        {sound && <div className="inventory-sound">
          <b>{label(sound.slot)} · {sound.name || 'Unnamed'}</b>
          <p>{number(sound.rate)} Hz · {sound.channels === 1 ? 'Mono' : 'Stereo'} · {sound.format} · {number(sound.bytes)} bytes</p>
          {assignments.length ? <div className="inventory-links">{assignments.map(a =>
            <button className="control" key={a.project + '-' + a.key} onClick={() => inspect(a.project, a.key)}>
              P0{a.project} · {address(a.key)}</button>)}</div> : <span>No live pad references in this snapshot</span>}
        </div>}
      </div>
    </div>
    <div className="inventory-native">
      <h3>P0{projectID} · Native project</h3>
      <p>{project.bpm ? project.bpm + ' BPM' : 'Tempo unlisted'} · {number(project.bytes)} bytes · {count(project.scenes.length, 'populated scene')}</p>
      {project.directoriesOnly && <p>Directory entries only. This does not establish a free project slot.</p>}
      {project.patterns.map(p => <p key={p.label}>{p.label} · {count(p.bars, 'bar')} · {count(p.notes, 'decoded note')}</p>)}
      {!!project.opaquePatterns.length && <p>Patterns present with undecoded notes · {project.opaquePatterns.map(p =>
        p.label + ' (' + p.bytes + ' bytes)').join(' · ')}</p>}
      {project.unknown > project.opaquePatterns.length &&
        <p>Other undecoded project files · {project.unknown - project.opaquePatterns.length}</p>}
      {!!project.scenes.length && <details><summary>Scenes and song order</summary>
        {project.scenes.map(s => <p key={s.number}>Scene {s.number} · A–D {s.patterns.join(' / ')} · {s.meter}</p>)}
        <p>Song order · {project.song.join(' → ') || 'Unlisted'}</p></details>}
    </div>
  </section>
}
