import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { discoverFirmware } from '../device/discovery.ts'
import { DiscoveryError, type Firmware } from '../device/identity.ts'
import type { Studio } from '../sequencer/studio.ts'
import './discovery.css'

interface Props {
  studio: Studio
  idle: boolean
  setChecking: (busy: boolean) => void
}

export function Discovery({ studio, idle, setChecking }: Props) {
  const { running, armed } = useSyncExternalStore(studio.subscribe, studio.snapshot)
  const [ready, confirm] = useState(false)
  const [progress, report] = useState('')
  const [error, fail] = useState('')
  const [result, show] = useState<Firmware & { time: string }>()
  const active = useRef<AbortController | null>(null)
  const blocked = !idle ? 'Disconnect MIDI above before checking.' :
    running || armed ? 'Stop playback and disarm recording before checking.' : ''

  useLayoutEffect(() => {
    const stop = () => active.current?.abort()
    const hidden = () => { if (document.hidden) { stop(); confirm(false) } }
    const off = studio.onAuditionStop(stop)
    document.addEventListener('visibilitychange', hidden)
    window.addEventListener('pagehide', stop)
    return () => {
      off()
      stop()
      active.current = null
      setChecking(false)
      document.removeEventListener('visibilitychange', hidden)
      window.removeEventListener('pagehide', stop)
    }
  }, [studio, setChecking])

  useLayoutEffect(() => {
    if (blocked) {
      active.current?.abort()
      confirm(false)
    }
  }, [blocked])

  async function check() {
    if (blocked || !ready || active.current || document.hidden || studio.midi.snapshot().phase !== 'idle') return
    const controller = active.current = new AbortController()
    confirm(false)
    show(undefined)
    fail('')
    setChecking(true)
    report('Checking MIDI availability…')
    try {
      const identity = await discoverFirmware(controller.signal, report)
      if (controller.signal.aborted) throw new DiscoveryError('Firmware check cancelled.')
      show({ ...identity, time: new Date().toLocaleString() })
    } catch (error) {
      fail(error instanceof DiscoveryError ? error.message : 'Could not verify firmware.')
    } finally {
      if (active.current === controller) {
        active.current = null
        setChecking(false)
        report('')
      }
    }
  }

  return <section className="drawer discovery" aria-label="Sampler identification"
    onKeyDown={event => { if (event.key !== 'Escape') event.stopPropagation() }}>
    <div>
      <h3>Check connected sampler</h3>
      <p>Reads identity and firmware over USB MIDI. Allow SysEx when prompted. No files or settings are changed.</p>
      <p className="inventory-hold"><b>Live inventory paused.</b> A sampler displayed an error during testing.
        Use the offline backup inspector below to explore sounds and projects.</p>
      <div className="discovery-actions">
        {progress ? <button className="control" onClick={() => active.current?.abort()}>Cancel check</button> : <>
          {blocked ? <strong>{blocked}</strong> :
            <label><input type="checkbox" checked={ready} onChange={event => confirm(event.currentTarget.checked)}/>
              Sampler stopped. Sample Tool, updater and other MIDI apps closed.</label>}
          <button className="control dark" disabled={!ready || !!blocked} onClick={check}>Check firmware</button>
        </>}
      </div>
    </div>
    <div className="firmware-screen" aria-live="polite" aria-atomic="true">
      <span>USB MIDI · Read only</span>
      {result ? <>
        <b>{result.product} · OS {result.os}</b>
        <div>{result.sku} · {result.mode} mode · SW {result.software}</div>
        <div>USB identity verified {result.time} · Session closed</div>
      </> : <strong>{progress || error || 'Firmware unchecked'}</strong>}
    </div>
  </section>
}
