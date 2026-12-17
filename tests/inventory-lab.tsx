// Built in memory by Playwright, separate from the application. No Web MIDI.
import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Replay } from './replay.ts'
import type { Inventory } from '../src/device/inventory.ts'
import { InventoryPanel } from '../src/ui/Inventory.tsx'
import '../src/style.css'
import '../src/ui/audio.css'
import '../src/ui/sequencer.css'
import '../src/ui/archive.css'
import './inventory-lab.css'

declare global {
  interface Window { deviceReply: (data: number[]) => Promise<number[] | null> }
}

function Lab() {
  const [active, setActive] = useState<AbortController>()
  const [message, report] = useState('')
  const [result, show] = useState<Inventory>()
  async function start() {
    const controller = new AbortController()
    setActive(controller)
    try {
      show(await new Replay().run(window.deviceReply,controller.signal,report))
      report('Simulation complete.')
    } catch (e) {
      report(controller.signal.aborted ? 'Simulation cancelled.' : (e as Error).message)
    } finally { setActive(undefined) }
  }
  return <>
    <h2>Simulated inventory · No MIDI</h2>
    <p role="status">{message}</p>
    {active ? <button onClick={() => active.abort()}>Cancel check</button> :
      !result && <button onClick={start}>Simulate inventory</button>}
    {result && <InventoryPanel data={result} time="simulated" close={() => show(undefined)}/>}
  </>
}

createRoot(document.getElementById('fixture')!).render(<Lab/>)
