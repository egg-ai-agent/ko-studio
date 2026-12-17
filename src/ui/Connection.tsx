import { useEffect, useRef } from 'react'
import type { MidiSession, SessionState } from '../midi/session.ts'
import { Icon } from './Icon.tsx'

interface ConnectionProps {
  state: SessionState
  checking: boolean
  session: MidiSession
  page: string
  switchView: (page:string) => void
  openGuide: () => void
}

export function Connection({ state, session, checking, openGuide, page, switchView }: ConnectionProps) {
  const { phase, input, output } = state
  const enabled = phase === 'enabled'
  const pending = phase === 'requesting' || input.opening || output.opening
  const status = pending ? 'Connecting…' : input.name && output.name ? 'Connected'
    : input.name ? 'Input only' : output.name ? 'Output only'
    : enabled ? 'Waiting for MIDI' : 'Disconnected'
  const error = state.error || input.error || output.error
  return <>
    <header>
      <div className="brand"><img src="/ko.svg" width="37" height="37" alt=""/>
        <h1>KO Studio</h1>
      </div>
      <span className="model">EP-133 K.O. II</span>
      <nav className="segments workspace" aria-label="Workspace">
        <button aria-pressed={!page} onClick={()=>switchView('')}>Sequencer</button>
        <button aria-pressed={page==='Samples'} onClick={()=>switchView('Samples')}
          title="Local WAV editor · stops playback and disarms recording"><Icon name="pulse" size={16}/>Samples</button>
        {['Library','Device','Academy'].map(label=><button key={label} aria-pressed={page===label}
          onClick={()=>switchView(label)}>{label}</button>)}
      </nav>
      <div className={'status' + (input.name || output.name ? ' live' : '')} role="status">
        <i/>{checking ? 'Checking device…' : status}
      </div>
      <button disabled={checking} className={'connect' + (enabled ? ' connected' : '')}
        onClick={event => {
          // Leave Enter available as a pad after a pointer-initiated connection.
          if (event.detail) event.currentTarget.blur()
          if (phase === 'idle') void session.connect()
          else session.disconnect()
        }}>
        <Icon name={enabled ? 'plug' : 'midi'} size={19}/>
        {enabled ? 'Disconnect' : pending ? 'Cancel' : 'Connect MIDI'}
      </button>
      <button className="help" aria-label="Quick guide" title="Quick guide" onClick={openGuide}>
        <Icon name="help" size={23}/>
      </button>
    </header>
    {enabled && <section className="routes" aria-label="MIDI ports">
      {(['input', 'output'] as const).map(direction => {
        const { choices, selected } = state[direction]
        const missing = selected && !choices.some(c => c.id === selected)
        return <label key={direction}>MIDI {direction}
          <select value={selected ?? 'auto'} onChange={event =>
            session.select(direction, event.target.value === 'auto' ? undefined : event.target.value)}>
            <option value="auto">Auto · EP-133</option>
            <option value="">Off</option>
            {missing && <option value={selected}>Offline · waiting for port</option>}
            {choices.map((port, i) =>
              <option value={port.id} key={port.id}>
                {port.name}{choices.filter(p => p.name === port.name).length > 1 ? ' (' + (i + 1) + ')' : ''}
              </option>)}
          </select></label>
      })}
      {!output.name && <span>MIDI output off · local sounds available</span>}
    </section>}
    {error && <div role="alert">{error}</div>}
  </>
}

export function Guide({ close }: { close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current?.showModal() }, [])
  return <dialog ref={ref} aria-label="Quick guide" onClose={close}>
    <button className="close" onClick={() => ref.current?.close()} aria-label="Close guide"><Icon name="close"/></button>
    <h2>Quick guide</h2>
    <h3>Build a beat</h3>
    <p>Play Classic house at 126 BPM. Auto uses MIDI when connected and preview drums otherwise. Sample tracks always play locally.
      Drag to paint steps. Shift-click a hit to edit velocity, chance and duration.
      Try Academy for a guided beat, or Library to save a named copy.</p>
    <h3>Edit a sound</h3>
    <p>Samples stops the sequencer and disarms recording. Import a WAV, create a kick or bass sound, or choose a listening example. Drag across the waveform, adjust the fades and audition through your system
      output. Choose a pad and press Assign to use the edit in Studio. Save copy also adds it to the sample shelf. Export WAV renders a new file.</p>
    <h3>Try a pad</h3>
    <p>Check Last in after a physical tap. Pad input enables local Sample and Preview tracks. Stop USB monitoring and lower the sampler speaker to avoid doubling. Unassigned pads without MIDI output are marked
      <b> SIM</b> and stay in this browser. The graphic responds to notes. USB monitoring is separate. Choose Find audio, check EP-133 → Mac mini Speakers and click Monitor. On the tested unit, turning the sampler volume to zero leaves USB audio audible.</p>
    <h3>Connect your K.O. II</h3>
    <p>Stop recording and sampling, exit Keys mode and lower the volume. Connect by USB-C,
      choose <b>Connect MIDI</b> in desktop Chrome and allow MIDI. Check both ports.
      Listen through the sampler or your usual audio setup. Start with a pad you can hear on the device and match its incoming velocity.</p>
    <p>The map assumes standard pads on the system channel. Custom pad channels and Keys mode can
      change what plays. IN shows received data. OUT means the browser accepted a send.</p>
    <h3>Play from the keyboard</h3>
    <p>Choose a group with A–D or its heading. Use 0–9, period and Enter to play.
      When a button has focus, Enter activates it. Esc releases held app notes.</p>
    <h3>Channel and velocity</h3>
    <p>Channel selects the MIDI destination within the port. Velocity sets how hard the note
      hits, from 1 to 127. Drag a dial up or down, use the arrow keys or double-click to reset.</p>
  </dialog>
}
