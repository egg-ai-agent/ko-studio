import { writeWave } from './wave.ts'

export interface Patch {
  voice:'Kick'|'Bass'
  root:number
  length:number
  character:number
}

export function frequency(root:number) {
  return 440*2**((root-69)/12)
}

// Synthesise directly into a new source WAV. No playback clock or audio device.
export function synthesise({voice,root,length,character}:Patch) {
  const within=(value:number,min:number,max:number)=>Number.isInteger(value)&&value>=min&&value<=max
  if(!['Kick','Bass'].includes(voice)||!within(root,24,48)||!within(length,80,1500)||!within(character,0,100))
    throw Error('Invalid synthesis parameters.')
  const rate=48000
  const pcm=new Float32Array(length*48)
  const hz=frequency(root)
  const colour=character/100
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
