import { writeWave } from './wave.ts'

// Deterministic original one-shots for the listening exercises.
export const examples = ['House kick','Handclap','Open hat','Delay test'] as const
export function example(name:typeof examples[number]) {
  const rate = 48000
  const samples = new Float32Array(rate * .5)
  let seed = 17, last = 0
  for (let i=0; i<samples.length; i++) {
    const t = i/rate
    seed = seed*16807 % 2147483647
    const noise = seed/1073741824-1
    const high = noise-last
    last = noise
    const pitch = Math.sin(2*Math.PI*(53*t+3.8*(1-Math.exp(-48*t))))
    const clap = Math.exp(-12*t)*(.3+Math.exp(-180*(t%0.017))*(t < .055 ? 1 : 0))
    const voice = name === 'House kick' ? pitch*Math.exp(-8*t)+.35*high*Math.exp(-230*t)
      : name === 'Handclap' ? (noise+.25*high)*clap
      : high*.56*Math.exp(-7*t)
    samples[i] = .58*voice*Math.min(1, i/24,(samples.length-i-1)/500)
  }
  if (name === 'Delay test') {
    const channels = [4800,5520].map(start => {
      const signal = new Float32Array(samples.length)
      for (let i=0; i<1200; i++) signal[start+i] = .7*Math.cos(i*.25)*Math.exp(-i/225)
      return signal
    })
    return writeWave({channels,rate})
  }
  return writeWave({channels:[samples],rate})
}
