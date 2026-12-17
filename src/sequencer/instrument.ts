import { validId, validRevision, type Revision } from '../samples/assets.ts'

export const sources = ['auto','midi','sample','preview'] as const
export type Source = typeof sources[number]
export interface Tone {
  filter:'off'|'lowpass'|'highpass'
  cutoff:number
  resonance:number
  drive:number
  bypass:boolean
}
export const dryTone:Readonly<Tone>={filter:'off',cutoff:2400,resonance:0,drive:0,bypass:false}

export interface Instrument {
  tone?:Tone
  id:string
  source:Source
  clip:Revision|null
  linked:boolean
  level:number
  pan:number
  tune:number
  attack:number
  release:number
  choke:number
  gated:boolean
}

export function instrument():Instrument {
  return {id:crypto.randomUUID(),source:'auto',clip:null,linked:false,
    level:-6,pan:0,tune:0,attack:0,release:6,choke:0,gated:false}
}

export function validateInstrument(i:Instrument) {
  const range=(n:number,lo:number,hi:number)=>Number.isInteger(n)&&n>=lo&&n<=hi
  const tone=i?.tone
  if(tone!==undefined && (!tone || Object.keys(tone).sort().join(' ')!=='bypass cutoff drive filter resonance' ||
    !['off','lowpass','highpass'].includes(tone.filter) || typeof tone.bypass!=='boolean' ||
    !range(tone.cutoff,20,20000)||!range(tone.resonance,0,12)||!range(tone.drive,0,24)))
    throw Error('Invalid filter or drive settings.')
  const keys='attack choke clip gated id level linked pan release source'+(tone?' tone':'')+' tune'
  if (!i || !validId(i.id) || Object.keys(i).sort().join(' ')!==keys ||
      !sources.includes(i.source) || i.clip!==null && !validRevision(i.clip) ||
      (i.source==='sample'||i.linked) && !i.clip || typeof i.linked!=='boolean' || typeof i.gated!=='boolean' ||
      !range(i.level,-60,6)||!range(i.pan,-100,100)||!range(i.tune,-24,24)||
      !range(i.attack,0,1000)||!range(i.release,0,3000)||!range(i.choke,0,8))
    throw Error('Invalid instrument or sample reference.')
}
export function route(i:Instrument,output:boolean) {
  return i.source==='auto' ? (output?'midi':'preview') : i.source
}

// Same decision at every absolute step in live and offline playback.
export function seeded(seed:number,index:number) {
  let x=(seed ^ Math.imul(index+1,0x9e3779b1))>>>0
  return ()=>{
    x=(x+0x6d2b79f5)|0
    let y=Math.imul(x^(x>>>15),1|x)
    y^=y+Math.imul(y^(y>>>7),61|y)
    return ((y^(y>>>14))>>>0)/4294967296
  }
}
