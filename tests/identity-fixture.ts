// Synthetic reply. The serial sentinel must never reach app state, UI or logs.
export const identity = [240,126,51,6,2,0,32,118,32,0,1,0,0,0,0,0,247]
export const metadata = 'product:EP-133;sku:TE032AS001;mode:normal;serial:PRIVATE_UNIT;os_version:3.7.9;sw_version:3.7.9;'

export function greeting(text = metadata, id = 257) {
  const bytes = new TextEncoder().encode(text)
  const frame = [240,0,32,118,51,64,32 + Math.floor(id / 128),id % 128,1,0]
  for (let i = 0; i < bytes.length; i += 7) {
    const part = bytes.slice(i, i + 7)
    frame.push(part.reduce((mask, byte, j) => mask + (byte >>> 7) * 2 ** j, 0), ...part.map(b => b & 127))
  }
  return new Uint8Array([...frame,247])
}
