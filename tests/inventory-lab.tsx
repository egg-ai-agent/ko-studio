// Built in memory by Playwright, separate from the application. No Web MIDI.
import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { checkIdentity, firmwareInquiry, identityInquiry, readFirmware } from '../src/device/identity.ts'
import { fileInquiry, fileReply } from '../src/device/file-wire.ts'
import { readInventory, type Inventory } from '../src/device/inventory.ts'
import { InventoryPanel } from '../src/ui/Inventory.tsx'
import '../src/style.css'
import '../src/ui/audio.css'
import '../src/ui/sequencer.css'
import '../src/ui/archive.css'
import './inventory-lab.css'

declare global {
  interface Window { deviceReply: (data: number[]) => Promise<number[] | null> }
}

async function run(signal: AbortSignal, progress: (message: string) => void) {
  async function exchange(packet: number[]) {
    signal.throwIfAborted()
    const reply = await window.deviceReply(packet)
    signal.throwIfAborted()
    if (!reply) {
      await new Promise<void>(resolve => signal.addEventListener('abort', () => resolve(), { once:true }))
      signal.throwIfAborted()
    }
    return Uint8Array.from(reply!)
  }
  checkIdentity(await exchange([...identityInquiry]))
  let id = 4093 // Exercise the request ID rollover in every run.
  const firmware = readFirmware(await exchange(firmwareInquiry(id)), id)
  return readInventory(firmware, async q => {
    id = id % 4095 + 1
    return fileReply(await exchange(fileInquiry(id, q)), id)
  }, progress)
}

function Lab() {
  const [active, setActive] = useState<AbortController>()
  const [message, report] = useState('')
  const [result, show] = useState<Inventory>()
  async function start() {
    const controller = new AbortController()
    setActive(controller)
    try {
      show(await run(controller.signal, report))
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
