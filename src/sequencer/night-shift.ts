import { describe, storeFiles } from '../samples/assets.ts'
import { original, type Edit } from '../samples/edit.ts'
import { example } from '../samples/examples.ts'
import { synthesise } from '../samples/synthesis.ts'
import { readWave, writeWave } from '../samples/wave.ts'
import { dryTone } from './instrument.ts'
import { initial, validate } from './library.ts'
import { hit } from './pattern.ts'

// Build a real, editable project on demand. No MIDI, playback or saved-project writes.
export async function nightShift() {
  const project=initial()
  const pattern=project.pattern
  pattern.name='Night shift · Bass mix'
  pattern.bars=4
  pattern.swing=54
  const hat=example('Open hat')
  const wood=Float32Array.from({length:9600},(_,i)=>.6*Math.sin(i*.079)*Math.exp(-i/1800))
  const originals=new Map<string,ArrayBuffer>()
  const [kick,clap,open,closed,block,bass]=pattern.tracks
  const sounds:[string,ArrayBuffer,Partial<Edit>][]=[
    ['Sub pulse',example('House kick'),{fadeOut:175}],
    ['Dry clap',example('Handclap'),{}],
    ['Silver hat',hat,{end:10560,fadeOut:3100}],
    ['Tight hat',hat,{end:3100,fadeOut:2950}],
    ['Wood block',writeWave({rate:48000,channels:[wood]}),{}],
    ['Round bass',synthesise({voice:'Bass',root:33,character:82,length:200}),{}],
  ]
  for(const [i,[name,file,changes]] of sounds.entries()) {
    const clip=await describe(name,file,{...original(readWave(file)),...changes})
    originals.set(clip.asset,file)
    const row=pattern.tracks[i]
    row.instrument.source='sample'
    row.instrument.clip=clip
    row.steps.fill(null)
  }
  kick.instrument.level=-3
  clap.instrument.pan=-8
  Object.assign(open.instrument,{level:-11,pan:22,choke:1})
  Object.assign(closed.instrument,{level:-12,pan:-27,choke:1,tune:3})
  Object.assign(block.instrument,{pan:43,tune:1,level:-10})
  bass.name='Bass'
  bass.instrument.level=-8
  bass.instrument.tone={...dryTone,filter:'lowpass',cutoff:550,drive:9}
  for(let bar=0;bar<4;bar++) {
    const start=bar*16
    for(let beat=0;beat<4;beat++) {
      const down=start+beat*4
      kick.steps[down]=hit(beat?110:118)
      if(beat%2) clap.steps[down]=hit(103)
      open.steps[down+2]=hit(beat%2?82:94)
      if(beat!==3||bar%2) closed.steps[down+3]=hit(beat%2?64:52)
    }
    for(const n of bar===3?[2,8,12,15]:bar%2?[3,8,14]:[3,7,11,15]) bass.steps[start+n-1]=hit(n===3?108:91)
    block.steps[start+7]=hit(65)
    block.steps[start+14]=hit(80)
    if(bar===3) clap.steps[start+15]=hit(52)
  }
  validate(project)
  await storeFiles(originals)
  return project
}
