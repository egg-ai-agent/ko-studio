import { banks } from '../midi/profile.ts'
import { projectNode, type Inquiry } from './file-wire.ts'
import { DiscoveryError, type Firmware } from './identity.ts'
import { inspectProject } from './project.ts'

// Simulation only. Do not attach a Web MIDI reader. See the incident record
// in docs/verification.md for the unresolved transfer interruption.
type Reader = (request: Inquiry) => Promise<Uint8Array>
type Entry = { id: number, flags: number, size: number, name: string }
export interface SoundInfo {
  slot: number
  bytes: number
  name: string
  channels: number
  rate: number
  format: string
}
export interface PadInfo {
  slot: number // Live pad metadata
  stored?: number // Project TAR, if present
}

function requireValid(condition: unknown, reason: string): asserts condition {
  if (!condition) throw new DiscoveryError(reason)
}
function number(value: unknown, min: number, max: number) {
  requireValid(typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max,
    'Unexpected numeric field in sampler metadata.')
  return value
}
const view = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset, bytes.length)
const text = (bytes: Uint8Array) => {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes) }
  catch { throw new DiscoveryError('Invalid text in inventory reply.') }
}

function entry(bytes: Uint8Array, offset: number): Entry & { next: number } {
  const end = bytes.indexOf(0, offset + 7)
  requireValid(end >= offset + 7 && end <= offset + 135, 'Incomplete inventory entry.')
  const data = view(bytes)
  return {
    id: data.getUint16(offset), flags: bytes[offset + 2], size: data.getUint32(offset + 3),
    name: text(bytes.subarray(offset + 7, end)), next: end + 1,
  }
}
function content(bytes: Uint8Array, page: number) {
  requireValid(bytes.length >= 2 && view(bytes).getUint16(0) === page, 'Inventory page out of order.')
  return bytes.subarray(2)
}

async function list(read: Reader, node: number, limit: number) {
  const results = new Map<number, Entry>()
  for (let page = 0; page < 128; page++) {
    const bytes = content(await read({ kind: 'list', node, page }), page)
    if (!bytes.length) return results
    for (let at = 0; at < bytes.length;) {
      const row = entry(bytes, at)
      requireValid(!results.has(row.id) && results.size < limit, 'Duplicate or excessive inventory entries.')
      results.set(row.id, row)
      at = row.next
    }
  }
  throw new DiscoveryError('Directory exceeded the page limit.')
}

async function metadata(read: Reader, node: number): Promise<Record<string, unknown>> {
  const raw: number[] = []
  for (let page = 0; page < 16; page++) {
    const bytes = content(await read({ kind: 'metadata', node, page }), page)
    requireValid(bytes.length && raw.length + bytes.length <= 8192, 'Incomplete or oversized metadata.')
    raw.push(...bytes)
    if (raw.at(-1) !== 0) continue
    try {
      const value = JSON.parse(text(Uint8Array.from(raw.slice(0, -1))))
      if (value && typeof value === 'object' && !Array.isArray(value)) return value
    } catch { /* Never surface raw personal metadata or a JSON parse excerpt. */ }
    throw new DiscoveryError('Invalid inventory metadata.')
  }
  throw new DiscoveryError('Metadata exceeded the page limit.')
}

async function storage(read: Reader) {
  const info = await metadata(read, 1000)
  const capacity = number(info.max_capacity, 1, 0xffffffff)
  const free = number(info.free_space_in_bytes, 0, capacity)
  const active = number((await metadata(read, 2000)).active, 3000, 11000)
  requireValid(projectNode(active), 'Unexpected active project.')
  return { capacity, free, active }
}

async function readSounds(read: Reader, progress: (message: string) => void) {
  const files = await list(read, 1000, 999)
  const sounds = new Map<number, SoundInfo>()
  for (const { id, size, flags } of [...files.values()].sort((a, b) => a.id - b.id)) {
    requireValid(id >= 1 && id <= 999 && (flags & 7) === 5, 'Unexpected sound slot.')
    if (sounds.size % 10 === 0) progress('Sound metadata · ' + (sounds.size + 1) + ' / ' + files.size)
    const info = await metadata(read, id)
    requireValid(typeof info.name === 'string' && info.name.length <= 128 &&
      typeof info.format === 'string' && /^[a-zA-Z0-9_.-]{1,32}$/.test(info.format), 'Unsupported sound metadata.')
    sounds.set(id, { slot: id, name: info.name, bytes: size, format: info.format,
      channels: number(info.channels, 1, 2), rate: number(info.samplerate, 1, 192000) })
  }
  return sounds
}

// Traverse only directories returned by the sampler. Pad ordinal 01 is the
// upper-left key in the observed hardware tree, not ascending MIDI note 36.
async function padsFor(read: Reader, project: number) {
  const children = await list(read, project, 32)
  const groupDir = children.get(project + 100)
  requireValid(groupDir && (groupDir.flags & 7) === 6, 'Missing project groups.')
  const groups = await list(read, groupDir.id, 4)
  const slots = new Map<number, number>()
  for (const [i, bank] of banks.entries()) {
    const group = groups.get(project + 200 + 100 * i)
    requireValid(group && (group.flags & 7) === 6, 'Missing project group.')
    const pads = await list(read, group.id, 12)
    for (const [index, pad] of bank.pads.entries()) {
      const node = pads.get(group.id + index + 1)
      requireValid(node && (node.flags & 7) === 5, 'Missing project pad.')
      slots.set(pad.note, number((await metadata(read, node.id)).sym, 0, 999))
    }
  }
  return slots
}

async function readProject(read: Reader, dir: Entry, budget: number) {
  const slots = await padsFor(read, dir.id)
  const header = await read({ kind: 'open', node: dir.id })
  const file = entry(header, 0)
  // A real header failed validation. Its precise layout is still unknown.
  // Keep the strict fixture contract until independent evidence is available.
  // Report the failed predicate without logging filenames or payloads.
  requireValid(file.id === dir.id, 'Project header node mismatch.')
  requireValid(file.next === header.length, 'Trailing project header bytes.')
  requireValid(header.length <= 128, 'Project header too long.')
  requireValid((file.flags & 7) === 6, 'Unexpected project header flags.')
  requireValid(file.size > 0, 'Empty project body.')
  requireValid(file.size % 512 === 0, 'Unaligned project body.')
  requireValid(file.size <= Math.min(budget,4 * 1048576), 'Project body exceeds read budget.')
  const tar = new Uint8Array(file.size)
  // GET is stateful. No other commands between open and the exact end.
  // Never issue a speculative read to find EOF.
  for (let page = 0, offset = 0; offset < file.size; page++) {
    requireValid(page < 16384, 'Project exceeded the page limit.')
    const bytes = content(await read({ kind: 'page', page }), page)
    requireValid(bytes.length && bytes.length <= file.size - offset, 'Invalid project page length.')
    tar.set(bytes, offset)
    offset += bytes.length
  }
  let source: ReturnType<typeof inspectProject>
  try { source = inspectProject(tar) }
  catch { throw new DiscoveryError('Invalid project archive. No inventory was saved.') }
  const pads = new Map<number, PadInfo>()
  let matched = 0, conflicts = 0, assigned = 0
  for (const [note, slot] of slots) {
    const stored = source.assignments.get(note)?.slot
    if (slot) assigned++
    if (stored === slot) matched++
    else if (stored !== undefined) conflicts++
    pads.set(note, { slot, stored })
  }
  const patterns = source.patterns.map(p => ({
    label: p.group + String(p.number).padStart(2, '0'), bars: p.bars, notes: p.notes.length,
  }))
  return { slot: Number(dir.name), pads, assigned, matched, conflicts, bytes: file.size,
    bpm: source.bpm, patterns, opaquePatterns: source.opaquePatterns, directoriesOnly: source.directoriesOnly,
    scenes: source.scenes, song: source.song, unknown: source.unknown.length }
}

export async function readInventory(firmware: Firmware, read: Reader, progress: (message: string) => void) {
  requireValid(firmware.product === 'EP-133' && firmware.sku === 'TE032AS001' && firmware.mode === 'normal' &&
    firmware.os === '2.6.1' && firmware.software === firmware.os, 'Inventory requires EP-133 OS 2.6.1 in normal mode.')
  progress('Reading sample storage…')
  const init = await read({ kind: 'init' })
  requireValid(init.length === 5 && view(init).getUint32(1) === 512, 'Unrecognised inventory session.')
  const root = await list(read, 0, 16)
  for (const [id, name] of [[1000, 'sounds'], [2000, 'projects']] as const) {
    const row = root.get(id)
    requireValid(row && row.name === name && (row.flags & 7) === 6, 'Unexpected sampler directory layout.')
  }
  const first = await storage(read)
  const dirs = await list(read, 2000, 9)
  requireValid(dirs.has(first.active), 'Active project missing from directory.')
  const sounds = await readSounds(read, progress)
  const projects = []
  let budget = 8 * 1048576
  for (const dir of [...dirs.values()].sort((a, b) => a.id - b.id)) {
    requireValid(projectNode(dir.id) && (dir.flags & 7) === 6 && dir.name === '0' + (dir.id / 1000 - 2),
      'Unexpected native project directory.')
    progress('Checking pads and project P' + dir.name + ' · ' + (projects.length + 1) + ' / ' + dirs.size)
    const project = await readProject(read, dir, budget)
    budget -= project.bytes
    projects.push(project)
  }
  const last = await storage(read)
  requireValid(last.capacity === first.capacity && last.free === first.free && last.active === first.active,
    'Storage or active project changed during the read. Keep the sampler idle.')
  return { capacity: first.capacity, free: first.free, active: first.active / 1000 - 2, sounds, projects }
}

export type Inventory = Awaited<ReturnType<typeof readInventory>>
