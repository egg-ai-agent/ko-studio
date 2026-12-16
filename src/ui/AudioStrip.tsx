import { useEffect, useRef, useSyncExternalStore } from 'react'
import { AudioMonitor, unsafe } from '../audio/monitor.ts'
import './audio.css'

const monitor = new AudioMonitor(navigator.mediaDevices)
function milliseconds(seconds?: number) {
  return seconds === undefined ? 'unknown' : (seconds * 1000).toFixed(1) + ' ms'
}

function Meters() {
  const ref = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const bars = ref.current!.querySelectorAll('i')
    const held = [0, 0]
    monitor.onPeak = peaks => peaks.forEach((peak, c) => {
      held[c] = Math.max(peak, held[c] * .8)
      const db = 20 * Math.log10(held[c] || 1e-6)
      bars[c].style.setProperty('--level', Math.min(100, Math.max(0, (db + 60) / .6)) + '%')
      if (peak >= .999) bars[c].classList.add('clip')
    })
    return () => { monitor.onPeak = () => {} }
  }, [])
  return <button ref={ref} className="meters" aria-label="Stereo input peaks, reset clip indicators"
    title="Input peak · −60 to 0 dBFS · click to clear red clip lights"
    onClick={() => ref.current?.querySelectorAll('i').forEach(i => i.classList.remove('clip'))}>
    <span>L<i/></span><span>R<i/></span>
  </button>
}

export function AudioStrip() {
  const s = useSyncExternalStore(monitor.subscribe, monitor.snapshot)
  useEffect(() => {
    const cleanup = monitor.watch()
    const stop = () => monitor.stop()
    window.addEventListener('pagehide', stop)
    return () => { cleanup(); window.removeEventListener('pagehide', stop) }
  }, [])
  const input = s.inputs.find(d => d.deviceId === s.input)
  const output = s.outputs.find(d => d.deviceId === s.output)
  const live = s.phase === 'live'
  const busy = s.phase !== 'idle'
  const settings = s.settings
  const risk = input && output && unsafe(input, output)
  return <section className="audio-strip" aria-label="Audio monitor">
    <div className="audio-head"><h2><span className={'lamp' + (live ? ' on' : '')}/> USB monitor</h2>
      <button className="control" onClick={() => busy ? monitor.stop() : void monitor.scan()}>
        {live ? 'Stop audio' : busy ? 'Cancel' : s.inputs.length ? 'Rescan' : 'Find audio'}
      </button></div>
    {(['input', 'output'] as const).map(side => {
      const devices = side === 'input' ? s.inputs : s.outputs
      return <label className="device" key={side}>Audio {side}
        <select disabled={busy} value={s[side]} onChange={e => monitor.select(side, e.target.value)}>
          <option value="">Select {side}</option>
          {s[side] && !devices.some(d => d.deviceId === s[side]) &&
            <option value={s[side]}>Offline · reconnect</option>}
          {devices.map(d => <option key={d.deviceId} value={d.deviceId}
            disabled={side === 'output' && !!input && unsafe(input, d)}>{d.label}</option>)}
        </select>
      </label>
    })}
    <div className="meter-box"><Meters key={s.phase}/>
      <label>Gain <input aria-label="Monitor gain" type="range" min={0} max={100} value={s.gain}
        onChange={e => monitor.volume(Number(e.target.value), s.mute)} />{s.gain}%</label></div>
    <div className="sound-actions">
      <button className="control" aria-pressed={s.mute} onClick={() => monitor.volume(s.gain, !s.mute)}>
        {s.mute ? 'Unmute' : 'Mute'}</button>
      {live ? <strong className="live-tag">Live</strong> :
        <button className="control dark" disabled={busy || !input || !output || risk}
          onClick={() => void monitor.start()}>{busy ? 'Opening…' : 'Monitor'}</button>}
    </div>
    <div className="signal-info">
      {s.error ? <div role="alert">{s.error}</div> :
        risk ? 'Feedback guard · choose a separate speaker output.' :
        settings ? <><b>{settings.channelCount ?? '?'} ch · {settings.sampleRate ?? '?'} Hz</b>
          {' · Browser estimates · capture ' + milliseconds(settings.latency) + ' / base ' +
          milliseconds(s.base) + ' / output ' + milliseconds(s.latency)}
          <details><summary>Stream settings</summary>
            {(['autoGainControl','noiseSuppression','echoCancellation'] as const).map(k =>
              <span key={k}>{k} {String(settings[k] ?? 'unknown')}　</span>)}
            Input meters are pre-gain. Red lights latch at full scale. Click meters to clear.
          </details></> :
        !s.inputs.length ? 'Find audio briefly opens the default input for permission. No sound is played or saved.' :
        !input ? 'Select the EP-133 USB input or reconnect it. No microphone is selected automatically.' :
        'Monitoring off · check the route. Start at low volume.'}
      {!monitor.explicit && ' Set macOS Sound → Output to Mac mini Speakers before monitoring.'}
    </div>
  </section>
}
