import { readWave, writeWave, type Sound } from './wave.ts'

const target=46875
const radius=32, phases=1024

// Blackman-windowed sinc, evaluated at each output frame's source phase.
// A small guard band lets the filter roll off before the new Nyquist limit.
function kernel(cutoff:number,phase:number) {
  const taps=new Float64Array(2*radius)
  let total=0
  for(let k=0;k<taps.length;k++) {
    const x=k-radius+1-phase
    const z=Math.PI*x/radius
    const window=.42+.5*Math.cos(z)+.08*Math.cos(2*z)
    const sinc=x===0?cutoff:Math.sin(Math.PI*x*cutoff)/(Math.PI*x)
    total+=taps[k]=sinc*window
  }
  return taps.map(v=>v/total)
}

function downsample(sound:Sound):Sound {
  const ratio=target/sound.rate
  const bank=new Map<number,Float64Array>()
  const frames=Math.max(1,Math.round(sound.channels[0].length*ratio))
  const channels=sound.channels.map(input=>{
    const output=new Float32Array(frames)
    for(let i=0;i<frames;i++) {
      const position=i/ratio, center=Math.floor(position)
      const phase=Math.round((position-center)*phases)
      let taps=bank.get(phase)
      if(!taps) {
        taps=kernel(.94*ratio,phase/phases)
        bank.set(phase,taps)
      }
      const first=center-radius+1
      let sum=0
      for(let j=Math.max(0,-first);j<Math.min(taps.length,input.length-first);j++) sum+=input[first+j]*taps[j]
      output[i]=sum
    }
    return output
  })
  return {rate:target,channels}
}

export function deviceWave(input:Sound) {
  const sound=input.rate>target?downsample(input):input
  const wav=writeWave(sound) // Reject clipping, including filter overshoot.
  const decoded=readWave(wav)
  if(!decoded.channels.some(c=>c.some(v=>v!==0))) throw Error('Sample is silent after PCM16 conversion.')
  return {wav,rate:decoded.rate,channels:decoded.channels.length,frames:decoded.channels[0].length}
}
