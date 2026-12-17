import { claimMidi } from '../midi/ownership.ts'
import { checkIdentity, DiscoveryError, firmwareInquiry, identityInquiry, readFirmware } from './identity.ts'

function target<T extends MIDIPort>(ports: Iterable<T>) {
  const candidates = [...ports].filter(port =>
    port.state === 'connected' && /^EP[ -]?133( MIDI)?( [0-9]+)?$/i.test(port.name?.trim() ?? ''))
  if (candidates.length !== 1 || !/^teenage engineering( ab)?$/i.test(candidates[0].manufacturer?.trim() ?? ''))
    return undefined
  return candidates[0]
}

// A permission prompt may remain open after cancellation. Only this waiter's
// successful return can advance the protocol, even if the browser grants it later.
async function wait<T>(pending: Promise<T>, signal: AbortSignal, ms: number) {
  const failure = Promise.withResolvers<never>()
  const cancel = () => failure.reject(signal.reason)
  const timeout = setTimeout(() => failure.reject(new DiscoveryError('Firmware check timed out. Check USB and close other MIDI tools.')), ms)
  signal.addEventListener('abort', cancel)
  try {
    if (signal.aborted) cancel()
    return await Promise.race([failure.promise, pending])
  } finally {
    clearTimeout(timeout)
    signal.removeEventListener('abort', cancel)
  }
}

async function query(access: MIDIAccess, cancel: AbortSignal, progress: (text: string) => void) {
  const input = target(access.inputs.values()), output = target(access.outputs.values())
  if (!input || !output || input.connection !== 'closed' || output.connection !== 'closed')
    throw new DiscoveryError('Connect one available teenage engineering EP-133 input and output via USB.')

  const changed = new AbortController()
  const signal = AbortSignal.any([cancel, changed.signal])
  const routeError = new DiscoveryError('EP-133 connection changed. Check the cable and start a new check.')
  const samePair = () => target(access.inputs.values()) === input && target(access.outputs.values()) === output
  const ready = () => samePair() && input.connection === 'open' && output.connection === 'open'
  let opened = false, finished = false
  access.onstatechange = () => {
    if (!samePair() || (opened && !ready())) changed.abort(routeError)
  }

  const exchange = async (id?: number) => {
    signal.throwIfAborted()
    if (!ready()) throw routeError
    const reply = Promise.withResolvers<Uint8Array>()
    try {
      input.onmidimessage = ({ data }) => {
        if (data?.[0] !== 0xf0) return // Ignore ordinary music and timing traffic.
        if (!ready()) reply.reject(routeError)
        else reply.resolve(data)
      }
      output.send(id === undefined ? [...identityInquiry] : firmwareInquiry(id))
      const bytes = await wait(reply.promise, signal, 1800)
      signal.throwIfAborted()
      if (!ready()) throw routeError
      return bytes
    } finally {
      input.onmidimessage = null
    }
  }

  const opening: MIDIPort[] = []
  try {
    for (const port of [input, output]) {
      signal.throwIfAborted()
      opening.push(port)
      const pending = port.open()
      void pending.then(() => {
        if (finished) return port.close()
      }).catch(() => {})
      await wait(pending, signal, 2500)
    }
    opened = true
    progress('Identifying the sampler…')
    checkIdentity(await exchange())
    const id = 1 + crypto.getRandomValues(new Uint16Array(1))[0] % 4095
    progress('Reading firmware…')
    return readFirmware(await exchange(id), id)
  } finally {
    finished = true
    access.onstatechange = null
    input.onmidimessage = null
    await wait(Promise.all(opening.map(port => port.close())), new AbortController().signal, 1500)
  }
}

// Sole entry point. No user-controlled path, device address, command or bytes.
export async function discoverFirmware(signal: AbortSignal, progress: (text: string) => void) {
  if (!window.isSecureContext || !navigator.requestMIDIAccess || !navigator.locks)
    throw new DiscoveryError('Use desktop Chrome on localhost or HTTPS for the firmware check.')
  const release = await claimMidi('exclusive').catch(() => {
    throw new DiscoveryError('MIDI is busy. Disconnect MIDI in other Studio tabs and finish any other checks.')
  })
  try {
    signal.throwIfAborted()
    progress('Waiting for MIDI SysEx permission…')
    const access = await wait(navigator.requestMIDIAccess({ sysex: true }), signal, 30000)
    signal.throwIfAborted()
    if (!access.sysexEnabled) throw new DiscoveryError('MIDI SysEx permission is required for this check.')
    return await query(access, signal, progress)
  } catch (error) {
    if (signal.aborted) throw new DiscoveryError('Firmware check cancelled.')
    if (error instanceof DiscoveryError) throw error
    if (error instanceof DOMException && ['SecurityError', 'NotAllowedError'].includes(error.name))
      throw new DiscoveryError('MIDI SysEx access blocked. Check site permissions in Chrome.')
    throw new DiscoveryError('MIDI port unavailable. Close other MIDI tools and check the USB cable.')
  } finally {
    release()
  }
}
