import { byNote, noteName } from './profile.ts'

export type Packet = [number, number, number]

export function notePacket(on: boolean, channel: number, note: number, velocity: number): Packet {
  if (!Number.isInteger(channel) || channel < 1 || channel > 16 ||
      !byNote.has(note) || !Number.isInteger(velocity) || velocity < 1 || velocity > 127) {
    throw new RangeError('Invalid pad, channel or velocity')
  }
  return [(on ? 0x90 : 0x80) | (channel - 1), note, on ? velocity : 0]
}

const system: Record<number, string> = {
  0xf1: 'Time code', 0xf2: 'Song position', 0xf3: 'Song select', 0xf6: 'Tune request',
  0xf8: 'Clock', 0xfa: 'Start', 0xfb: 'Continue', 0xfc: 'Stop',
  0xfe: 'Active sense', 0xff: 'Reset',
}

export interface Message {
  label: string
  channel?: number
  detail?: string
  note?: number
  velocity?: number
  gate?: 'on' | 'off'
}

export function decode(bytes: ArrayLike<number>): Message {
  const [status, a, b] = [bytes[0], bytes[1], bytes[2]]
  const kind = status >> 4
  if (kind === 15) return { label: system[status] ?? 'System' }
  const size = kind === 12 || kind === 13 ? 2 : 3
  if (kind < 8 || bytes.length !== size || a > 127 || (size === 3 && b > 127)) {
    return { label: 'Invalid' }
  }
  const channel = (status & 15) + 1
  switch (kind) {
    case 8:
    case 9: {
      const on = kind === 9 && b > 0
      return {
        label: on ? 'Note on' : 'Note off', channel, note: a, velocity: b,
        gate: on ? 'on' : 'off', detail: noteName(a) + ' / ' + a,
      }
    }
    case 10: return { label: 'Poly pressure', channel, detail: noteName(a) + ' / ' + b }
    case 11: return { label: 'Control change', channel, detail: 'CC ' + a + ' / ' + b }
    case 12: return { label: 'Program change', channel, detail: String(a) }
    case 13: return { label: 'Pressure', channel, detail: String(a) }
    default: return { label: 'Pitch bend', channel, detail: String((b << 7) + a - 8192) }
  }
}

export function hex(bytes: ArrayLike<number>) {
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join(' ').toUpperCase()
}
