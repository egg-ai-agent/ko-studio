import { writeWave } from './wave.ts'

export interface Patch {
  voice:'Kick'|'Bass'|'Hi-hat'|'Perc'
  root:number
  length:number
  character:number
}

export function frequency(root:number) {
  return 440*2**((root-69)/12)
}

export function baseHz(voice:Patch['voice'],root:number) {
  const hz=frequency(root)
  return voice==='Hi-hat'?2300+hz*27:voice==='Perc'?hz*4:hz
}

// Synthesise directly into a new source WAV. No playback clock or audio device.
export function synthesise({voice,root,length,character}:Patch) {
  const within=(value:number,min:number,max:number)=>Number.isInteger(value)&&value>=min&&value<=max
  if(!['Kick','Bass','Hi-hat','Perc'].includes(voice)||!within(root,24,48)||!within(length,80,1500)||!within(character,0,100))
    throw Error('Invalid synthesis parameters.')
  const rate=48000
  const pcm=new Float32Array(length*48)
  const hz=frequency(root)
  const colour=character/100
  if(voice==='Hi-hat'||voice==='Perc') {
    // A repeatable noise exciter lets timbre changes be compared on the same strike.
    let seed=133, previous=0, last=0
    const hat=voice==='Hi-hat'
    const ratios=[1,1.342,1.745,2.133,2.697,3.111]
    const base=baseHz(voice,root)
    for(let n=0;n<pcm.length;n++) {
      const t=n/rate
      const edge=Math.min(1,n/12,(pcm.length-1-n)/384)
      seed=(Math.imul(seed,1664525)+1013904223)>>>0
      const noise=seed/2147483648-1
      const bright=(noise-2*previous+last)*.25
      last=previous
      previous=noise
      const phase=2*Math.PI*base*t
      const decay=Math.exp(-5.5*n/pcm.length)
      if(hat) {
        let metal=0
        for(const ratio of ratios) metal+=Math.sin(phase*ratio)
        pcm[n]=edge*decay*((.95-.48*colour)*bright+.085*colour*metal)
      } else {
        const bend=colour*1.5*(1-Math.exp(-120*t))
        const body=.64*Math.sin(phase+bend)
        const ring=.24*colour*Math.sin(phase*2.61)*Math.exp(-12*t)
        pcm[n]=edge*decay*(body+ring+.1*bright*Math.exp(-230*t))
      }
    }
    return writeWave({rate,channels:[pcm]})
  }
  const kick=voice==='Kick'
  for(let n=0;n<pcm.length;n++) {
    const t=n/rate
    const edge=Math.min(1,n/(kick?24:192),(pcm.length-1-n)/576)
    const envelope=edge*Math.exp(-(kick?5:1.5)*n/pcm.length)
    // Integrate the rapidly falling frequency for phase continuity.
    const sweep=kick?colour*260*(1-Math.exp(-65*t))/65:0
    const phase=2*Math.PI*(hz*t+sweep)
    const harmonics=kick?0:colour*Math.exp(-5*t)*(.42*Math.sin(phase*2)+.25*Math.sin(phase*3)+.12*Math.sin(phase*5))
    pcm[n]=.8*envelope*(Math.sin(phase)+harmonics)/(kick?1:1+.79*colour)
  }
  return writeWave({rate,channels:[pcm]})
}
