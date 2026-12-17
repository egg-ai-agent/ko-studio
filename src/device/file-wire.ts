import { DiscoveryError, matches, transaction, unpack } from './identity.ts'

// Simulation only. No writable flags, configurable paths, arbitrary payloads,
// subscription, playback, sound GET or generic command escape hatch.
export type Inquiry =
  | { kind: 'init' }
  | { kind: 'list' | 'metadata', node: number, page: number }
  | { kind: 'open', node: number }
  | { kind: 'page', page: number }

export const projectNode = (id: number) => Number.isInteger(id) && id >= 3000 && id <= 11000 && id % 1000 === 0
const within = (n: number, lo: number, hi: number) => Number.isInteger(n) && n >= lo && n <= hi
const word = (n: number) => [n >> 8, n & 255]

function payload(q: Inquiry) {
  if (q.kind === 'init') return [1, 0, 0, 64, 0, 0] // No subscription, 4 MiB maximum.
  if (q.kind === 'page' && within(q.page, 0, 16383)) return [3, 1, ...word(q.page)]
  if (q.kind === 'open' && projectNode(q.node)) return [3, 0, ...word(q.node), 0, 0, 0, 0]
  if (q.kind === 'list' || q.kind === 'metadata') {
    const { node, page } = q
    const offset = node % 1000
    const project = projectNode(node - offset)
    const directory = node === 1000 || node === 2000
    if (q.kind === 'list' && within(page, 0, 127) &&
        (node === 0 || directory || (project && [0,100,200,300,400,500].includes(offset))))
      return [4, ...word(page), ...word(node)]
    const pad = project && offset >= 200 && offset < 600 && within(offset % 100, 1, 12)
    if (q.kind === 'metadata' && within(page, 0, 15) && (directory || within(node, 1, 999) || pad))
      return [7, 2, ...word(node), ...word(page)]
  }
  throw new DiscoveryError('Blocked an unsupported inventory request.')
}

export function fileInquiry(id: number, query: Inquiry) {
  const raw = payload(query)
  const packet = [...transaction(id, 0x60), 5]
  for (let at = 0; at < raw.length; at += 7) {
    const group = raw.slice(at, at + 7)
    const mask = group.reduce((bits, byte, j) => bits | ((byte >> 7) << j), 0)
    packet.push(mask, ...group.map(byte => byte & 127))
  }
  return [...packet, 0xf7]
}

export function fileReply(data: Uint8Array, id: number) {
  if (!matches(data, [...transaction(id, 0x20), 5, 0]))
    throw new DiscoveryError('Unexpected or declined inventory reply. Check for other MIDI clients.')
  return unpack(data.subarray(10, -1))
}
