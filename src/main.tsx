import { AudioStrip } from './ui/AudioStrip.tsx'
import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { MidiSession } from './midi/session.ts'
import type { Group } from './midi/profile.ts'
import { Connection, Guide } from './ui/Connection.tsx'
import { Dial, PadGrid } from './ui/Controls.tsx'
import { Display } from './ui/Display.tsx'
import { Monitor } from './ui/Monitor.tsx'
import { Icon } from './ui/Icon.tsx'
import './style.css'

const session = new MidiSession()

function useMidi() {
  const [state, setState] = useState(() => session.snapshot())
  useEffect(() => {
    // Coalesce visual updates only. MIDI never waits on the render loop.
    let frame = 0
    const unsubscribe = session.subscribe(() => {
      if (!frame) frame = requestAnimationFrame(() => {
        frame = 0
        setState(session.snapshot())
      })
    })
    const hide = () => { if (document.hidden) session.releaseAll() }
    window.addEventListener('blur', session.releaseAll)
    window.addEventListener('pagehide', session.disconnect)
    document.addEventListener('visibilitychange', hide)
    return () => {
      unsubscribe()
      cancelAnimationFrame(frame)
      window.removeEventListener('blur', session.releaseAll)
      window.removeEventListener('pagehide', session.disconnect)
      document.removeEventListener('visibilitychange', hide)
      session.disconnect()
    }
  }, [])
  return state
}

function App() {
  const state = useMidi()
  const [guide, setGuide] = useState(false)
  const [group, setGroup] = useState<Group>('A')
  const [channel, setChannel] = useState(1)
  const [velocity, setVelocity] = useState(100)
  const [numbers, setNumbers] = useState(false)

  return <main>
    <Connection state={state} session={session} openGuide={() => {
      session.releaseAll()
      setGuide(true)
    }}/>
    <AudioStrip/>
    <section className="deck" aria-label="MIDI controls">
      <Display state={state} />
      <div className="dials">
        <Dial label="Channel" value={channel} reset={1} max={16} onChange={setChannel}/>
        <Dial label="Velocity" value={velocity} reset={100} max={127} onChange={setVelocity}/>
      </div>
    </section>
    <PadGrid {...{ group, setGroup, channel, velocity, numbers, state, session, dialogOpen: guide }}/>
    <div className="legend">
      <Icon name="keyboard" size={19}/>
      <span><b>A–D</b> Group</span><span><b>0–9 &nbsp; . &nbsp; ↵</b> Play pads</span>
      <div className="labels" aria-label="Pad labels" role="group">
        <button aria-pressed={!numbers} onClick={() => setNumbers(false)}>Notes</button>
        <button aria-pressed={numbers} onClick={() => setNumbers(true)}>Numbers</button>
      </div>
    </div>
    <Monitor history={state.history} session={session} />
    {guide && <Guide close={() => setGuide(false)}/>}
  </main>
}

createRoot(document.getElementById('root')!).render(<StrictMode><App/></StrictMode>)
