// Read the sample clock from the file. Browser audio decoding can resample
// to the listening device, which would change the editor's frame numbers.
export interface Sound {
  rate: number
  channels: Float32Array[]
}

export const maxBytes = 24 * 1024 * 1024
export const maxSeconds = 15

export function waveHeader(file:ArrayBuffer) {
  const view = new DataView(file)
  const short = (at:number) => view.getUint16(at,true)
  const word = (at:number) => view.getUint32(at,true)
  const tag = (at:number) => String.fromCharCode(...new Uint8Array(file,at,4))
  if (file.byteLength > maxBytes) throw Error('Choose a WAV up to 24 MiB.')
  if (file.byteLength < 12 || tag(0) !== 'RIFF' || tag(8) !== 'WAVE')
    throw Error('Choose an uncompressed RIFF WAV file.')
  const limit = word(4)+8
  if (limit > file.byteLength) throw Error('Incomplete WAV file.')
  let fmt = 0, data = 0, size = 0
  for (let at = 12; at < limit;) {
    if (at+8 > limit) throw Error('Incomplete WAV chunk.')
    const id = tag(at), length = word(at+4)
    at += 8
    if (at+length > limit) throw Error('Incomplete WAV chunk.')
    if (id === 'fmt ') {
      if (fmt || length < 16) throw Error('Invalid WAV format header.')
      fmt = at
    }
    if (id === 'data') {
      if (data) throw Error('Multiple WAV data chunks are unsupported.')
      data = at
      size = length
    }
    at += length + (length & 1) // RIFF chunks are word-aligned.
  }
  if (!fmt || !size) throw Error('Missing WAV format or audio data.')
  const format = short(fmt), count = short(fmt+2), rate = word(fmt+4)
  const stride = short(fmt+12), bits = short(fmt+14)
  if (![1,2].includes(count) || rate < 8000 || rate > 96000)
    throw Error('Choose a mono or stereo WAV at 8–96 kHz.')
  if (!(format === 1 && [8,16,24,32].includes(bits) || format === 3 && bits === 32))
    throw Error('Use standard PCM WAV (8/16/24/32-bit) or 32-bit float WAV.')
  if (stride !== count*bits/8 || size % stride || word(fmt+8) !== rate*stride)
    throw Error('Invalid WAV frame alignment.')
  const frames = size/stride
  if (frames > rate*maxSeconds) throw Error('Choose a sample up to 15 seconds long.')

  return {format,count,rate,stride,bits,frames,data}
}

export function readWave(file: ArrayBuffer): Sound {
  const {format,count,rate,stride,bits,frames,data}=waveHeader(file)
  const view=new DataView(file)
  const short=(at:number)=>view.getUint16(at,true)
  function sample(at:number) {
    if (format === 3) {
      const value = view.getFloat32(at,true)
      if (!Number.isFinite(value) || Math.abs(value) > 16) throw Error('Invalid float audio level.')
      return value
    }
    if (bits === 8) return (view.getUint8(at)-128)/128
    if (bits === 16) return view.getInt16(at,true)/32768
    if (bits === 24) return (view.getInt8(at+2)*65536 + short(at))/8388608
    return view.getInt32(at,true)/2147483648
  }

  const channels = Array.from({length:count},(_,c) => {
    const samples = new Float32Array(frames)
    for (let i=0, at=data+c*bits/8; i<frames; i++, at+=stride) samples[i] = sample(at)
    return samples
  })
  return { rate, channels }
}

export function writeWave({rate,channels}:Sound): ArrayBuffer {
  const frames = channels[0].length
  const stride = channels.length*2
  const buffer = new ArrayBuffer(44+frames*stride)
  const view = new DataView(buffer)
  const tag = (at:number, value:string) => new Uint8Array(buffer,at,4).set(new TextEncoder().encode(value))
  const short = (at:number, value:number) => view.setUint16(at,value,true)
  const word = (at:number, value:number) => view.setUint32(at,value,true)
  tag(0,'RIFF')
  word(4,buffer.byteLength-8)
  tag(8,'WAVE')
  tag(12,'fmt ')
  word(16,16)
  short(20,1)
  short(22,channels.length)
  word(24,rate)
  word(28,rate*stride)
  short(32,stride)
  short(34,16)
  tag(36,'data')
  word(40,frames*stride)
  for (let c=0; c<channels.length; c++) {
    for (let i=0; i<frames; i++) {
      const value = channels[c][i]
      if (!(Math.abs(value) <= 1)) throw Error('Reduce gain or normalise before exporting.')
      view.setInt16(44+i*stride+c*2,Math.min(32767,Math.round(value*32768)),true)
    }
  }
  return buffer
}
