import { projectFixture } from './archive-fixture.ts'
import type { Inquiry } from '../src/device/file-wire.ts'

export const firmware = { product:'EP-133', sku:'TE032AS001', mode:'normal', os:'2.6.1', software:'2.6.1' }
const word = (n: number) => [n >>> 8, n & 255]
const wide = (n: number) => [...word(n >>> 16), ...word(n & 65535)]
const entry = (id: number, name: string, flags = 14, bytes = 0) =>
  [...word(id), flags, ...wide(bytes), ...Buffer.from(name), 0]

// Independent fake device. It accepts only the literal discovery operations below.
export function inventoryFixture() {
  const first = projectFixture('recent'), empty = projectFixture('folders')
  const folders = new Map<number, number[]>([
    [0, [...entry(1000, 'sounds'), ...entry(2000, 'projects')]],
    [1000, [...entry(17, '017', 29, 64000), ...entry(257, '257', 29, 180000)]],
    [2000, [...entry(3000, '01'), ...entry(8000, '06')]],
  ])
  const fields = new Map<number, Record<string, unknown>>([
    [1000, { max_capacity:64000000, free_space_in_bytes:29000000 }], [2000, { active:3000 }],
    [17, { name:'Synthetic Kick', channels:1, samplerate:46875, format:'s16', private:'HIDDEN_SENTINEL' }],
    [257, { name:'Crème Hat', channels:2, samplerate:44100, format:'s16' }],
  ])
  for (const id of [3000, 8000]) {
    folders.set(id, entry(id + 100, 'groups'))
    folders.set(id + 100, [...'ABCD'].flatMap((g, i) => entry(id + 200 + i * 100, g)))
    for (let group = id + 200; group <= id + 500; group += 100) {
      const rows = []
      for (let pad = 1; pad <= 12; pad++) {
        rows.push(...entry(group + pad, String(pad).padStart(2, '0'), 29))
        fields.set(group + pad, { sym:group + pad === 3201 ? 17 : 0 })
      }
      folders.set(group, rows)
    }
  }
  let bytes: Uint8Array = new Uint8Array()
  let offset = 0
  function response(q: Inquiry): number[] {
    if (offset < bytes.length && q.kind !== 'page') throw Error('Interrupted GET')
    switch (q.kind) {
      case 'init': return [0, ...wide(512)]
      case 'list': return [...word(q.page), ...(q.page === 0 ? folders.get(q.node)! : [])]
      case 'metadata': {
        const json = Buffer.from(JSON.stringify(fields.get(q.node)) + '\0')
        return [...word(q.page), ...json.slice(q.page * 45, q.page * 45 + 45)]
      }
      case 'open':
        if (q.node !== 3000 && q.node !== 8000) throw Error('Not a listed project')
        bytes = q.node === 3000 ? first : empty
        offset = 0
        return entry(q.node, q.node === 3000 ? '01' : '06', 14, bytes.length)
      case 'page': {
        if (offset >= bytes.length || offset !== q.page * 324) throw Error('Duplicate, skipped or post-EOF read')
        const chunk = bytes.slice(offset, offset + 324)
        offset += chunk.length
        return [...word(q.page), ...chunk]
      }
    }
  }
  return { fields, folders, response }
}
