import { AudioStrip } from './ui/AudioStrip.tsx'
import { Activity, memo, useCallback, StrictMode, useEffect, useState, useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import { MidiSession } from './midi/session.ts'
import type { Group } from './midi/profile.ts'
import { Connection, Guide } from './ui/Connection.tsx'
import { Dial, PadGrid } from './ui/Controls.tsx'
import { Display } from './ui/Display.tsx'
import { BackupPanel } from './ui/Backup.tsx'
import { Discovery } from './ui/Discovery.tsx'
import { Monitor } from './ui/Monitor.tsx'
import { Icon } from './ui/Icon.tsx'
import './style.css'

import { Studio } from './sequencer/studio.ts'
import { Sequencer } from './ui/Sequencer.tsx'
import type { Track } from './sequencer/pattern.ts'
import { Samples, type EditTarget } from './ui/Samples.tsx'
import './ui/mixer.css'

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
    window.addEventListener('blur', studio.releaseAll)
    window.addEventListener('pagehide', leave)
    document.addEventListener('visibilitychange', hide)
    return () => {
      unsubscribe()
      cancelAnimationFrame(frame)
      window.removeEventListener('blur', studio.releaseAll)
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
  const [panel,setPanel]=useState('')
  const [checking, setChecking] = useState(false)
  const [target,setTarget]=useState<EditTarget>()
  const openSound=useCallback((track:Track)=>{
    studio.leaveStudio()
    setTarget({note:track.note,clip:track.instrument.clip,linked:track.instrument.linked})
    showSamples(true)
    setPanel('')
  },[])
  const [group, setGroup] = useState<Group>('A')
  const showStudio=useCallback((bank:Group)=>{
    setGroup(bank)
    setPanel('')
    window.scrollTo(0,0)
  },[])
  const work = studio.workspace
  const {channel, velocity, numbers} = useSyncExternalStore(work.subscribe, work.snapshot).doc.prefs
  const setChannel = (n:number) => work.edit(d=>{d.prefs.channel=n})
  const setVelocity = (n:number) => work.edit(d=>{d.prefs.velocity=n})
  const setNumbers = (value:boolean) => work.edit(d=>{d.prefs.numbers=value})

  return <main>
    <Connection state={state} session={session} checking={checking} page={samples?'Samples':panel} switchView={next => {
      if (next==='Samples' && !samples) {
        studio.leaveStudio()
        setTarget(undefined)
      }
      showSamples(next==='Samples')
      setPanel(next==='Samples' || next===panel ? '' : next)
    }} openGuide={() => {
      studio.releaseAll()
      setGuide(true)
    }}/>
    <AudioStrip/>
    {samples !== undefined && <Samples active={samples} work={work} target={target} back={()=>showSamples(false)}/>}
    {!samples && panel==='Device' && <Discovery studio={studio} idle={state.phase==='idle'} setChecking={setChecking}/>}
    {!samples && panel==='Device' && <BackupPanel studio={studio} showStudio={showStudio}/>}
    {!samples && panel==='Device' && <Monitor history={state.history} session={session}/>}
    <Activity mode={samples ? 'hidden' : 'visible'}>
    <Board panel={panel} openSound={openSound} studio={studio} routes={state.input.name+'|'+state.output.name}/>
    <div className="pads-title"><h2>Performance pads</h2><span>Sample pads play locally · other pads follow their source</span></div>
    <section className="deck" aria-label="MIDI controls">
      <Display state={state} />
      <div className="dials">
        <Dial label="Channel" value={channel} reset={1} max={16} onChange={setChannel}/>
        <Dial label="Velocity" value={velocity} reset={100} max={127} onChange={setVelocity}/>
      </div>
    </section>
    <PadGrid {...{ group, setGroup, channel, velocity, numbers, state, session:studio, dialogOpen: guide }}/>
    <div className="legend">
      <Icon name="keyboard" size={19}/>
      <span><b>A–D</b> Group</span><span><b>0–9 &nbsp; . &nbsp; ↵</b> Play pads</span>
      <div className="labels" aria-label="Pad labels" role="group">
        <button aria-pressed={!numbers} onClick={() => setNumbers(false)}>Notes</button>
        <button aria-pressed={numbers} onClick={() => setNumbers(true)}>Numbers</button>
      </div>
    </div>
    {panel!=='Device' && <Monitor history={state.history} session={session} />}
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
