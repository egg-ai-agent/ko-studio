// The short firmware check ends after identity and GREET.
export const identityInquiry = [0xf0, 0x7e, 0x7f, 6, 1, 0xf7] as const

export class DiscoveryError extends Error {}

export function transaction(id: number, direction: 0x20 | 0x60) {
  if (!Number.isInteger(id) || id < 1 || id > 4095) throw new DiscoveryError('Invalid inquiry ID.')
  return [0xf0, 0, 0x20, 0x76, 0x33, 0x40, direction | (id >> 7), id & 127]
}

export function firmwareInquiry(id: number) {
  return [...transaction(id, 0x60), 1, 0xf7]
}

export function matches(data: Uint8Array, prefix: number[]) {
  return data.length <= 1024 && data.at(-1) === 0xf7 &&
    prefix.every((byte, i) => data[i] === byte) && !data.subarray(1, -1).some(byte => byte > 127)
}

export function checkIdentity(data: Uint8Array) {
  // Universal reply, device 33h, teenage engineering, family 32, member 1.
  // The four revision bytes can all be zero. Never derive an OS version from them.
  if (data.length !== 17 || !matches(data, [0xf0, 0x7e, 0x33, 6, 2, 0, 0x20, 0x76, 32, 0, 1, 0]))
    throw new DiscoveryError('Unexpected MIDI identity. Firmware was not requested.')
}

export function unpack(data: Uint8Array) {
  const bytes: number[] = []
  for (let i = 0; i < data.length; i += 8) {
    const count = Math.min(7, data.length - i - 1)
    if (!count || data[i] >> count) throw new DiscoveryError('Invalid device reply packing.')
    for (let j = 0; j < count; j++) {
      bytes.push(data[i + 1 + j] | ((data[i] >> j & 1) << 7))
    }
  }
  return Uint8Array.from(bytes)
}

export function readFirmware(data: Uint8Array, id: number) {
  // Correlate the response and require success before decoding any metadata.
  if (data.length < 13 || !matches(data, [...transaction(id, 0x20), 1, 0]))
    throw new DiscoveryError('Unexpected or declined firmware reply. Close other MIDI tools and try again.')
  const metadata = String.fromCharCode(...unpack(data.subarray(10, -1))).replace(/\0+$/, '')
  if (/[^ -~]/.test(metadata)) throw new DiscoveryError('Invalid firmware metadata.')
  const fields = metadata.split(';')
  function field(key: string) {
    const entries = fields.filter(entry => entry.startsWith(key + ':'))
    if (entries.length > 1) throw new DiscoveryError('Duplicate firmware fields.')
    return entries[0]?.slice(key.length + 1)
  }
  const product = field('product'), sku = field('sku'), base = field('base_sku'), mode = field('mode')
  if (product !== 'EP-133' || sku !== 'TE032AS001' || (base !== undefined && base !== sku) || mode !== 'normal')
    throw new DiscoveryError('Expected an EP-133 in normal mode. Firmware unverified.')
  const os = field('os_version'), software = field('sw_version')
  if (!os || !/^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(os) || software !== os)
    throw new DiscoveryError('Missing, invalid or conflicting firmware versions.')
  // The reply can include unit identifiers. Nothing else leaves this parser.
  return { product, sku, mode, os, software }
}

export type Firmware = ReturnType<typeof readFirmware>
