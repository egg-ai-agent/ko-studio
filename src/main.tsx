import { AudioStrip } from './ui/AudioStrip.tsx'
import { Activity, memo, StrictMode, useEffect, useState, useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import { MidiSession } from './midi/session.ts'
import type { Group } from './midi/profile.ts'
import { Connection, Guide } from './ui/Connection.tsx'
import { Dial, PadGrid } from './ui/Controls.tsx'
import { Display } from './ui/Display.tsx'
import { Monitor } from './ui/Monitor.tsx'
import { Icon } from './ui/Icon.tsx'
import './style.css'

import { Studio } from './sequencer/studio.ts'
import { Sequencer } from './ui/Sequencer.tsx'
import { Samples } from './ui/Samples.tsx'

const session = new MidiSession()
const studio = new Studio(session)
const Board = memo(Sequencer)
void studio.workspace.restore()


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
    const hide = () => { if (document.hidden) { studio.background(); studio.workspace.checkpoint() } }
    const leave = () => { studio.workspace.checkpoint(); studio.close(); session.disconnect() }
    window.addEventListener('blur', session.releaseAll)
    window.addEventListener('pagehide', leave)
    document.addEventListener('visibilitychange', hide)
    return () => {
      unsubscribe()
      cancelAnimationFrame(frame)
      window.removeEventListener('blur', session.releaseAll)
      window.removeEventListener('pagehide', leave)
      document.removeEventListener('visibilitychange', hide)
      session.disconnect()
    }
  }, [])
  return state
}

function App() {
  const state = useMidi()
  const [guide, setGuide] = useState(false)
  const [samples, showSamples] = useState<boolean>()
  const [group, setGroup] = useState<Group>('A')
  const work = studio.workspace
  const {channel, velocity, numbers} = useSyncExternalStore(work.subscribe, work.snapshot).doc.prefs
  const setChannel = (n:number) => work.edit(d=>{d.prefs.channel=n})
  const setVelocity = (n:number) => work.edit(d=>{d.prefs.velocity=n})
  const setNumbers = (value:boolean) => work.edit(d=>{d.prefs.numbers=value})

  return <main>
    <Connection state={state} session={session} samples={!!samples} switchView={next => {
      if (next === !!samples) return
      if (next) studio.stop()
      showSamples(next)
    }} openGuide={() => {
      session.releaseAll()
      setGuide(true)
    }}/>
    <AudioStrip/>
    {samples !== undefined && <Samples active={samples}/>}
    <Activity mode={samples ? 'hidden' : 'visible'}>
    <Board studio={studio} routes={state.input.name+'|'+state.output.name}/>
    <div className="pads-title"><h2>Performance pads</h2><span>Channel and velocity · MIDI out</span></div>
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
    </Activity>
    {guide && <Guide close={() => setGuide(false)}/>}
  </main>
}

const root = createRoot(document.getElementById('root')!)
root.render(<StrictMode><App/></StrictMode>)
if (import.meta.hot) import.meta.hot.dispose(() => {
  studio.workspace.checkpoint()
  studio.close()
  root.unmount()
})
