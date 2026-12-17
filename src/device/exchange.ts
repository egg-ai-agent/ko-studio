import { address } from './local-copy.ts'
import { storeZip } from './zip.ts'
import { assetFile, decodeRevision, type Revision } from '../samples/assets.ts'
import { render } from '../samples/edit.ts'
import { deviceWave } from '../samples/device-wave.ts'
import { maxBundle } from '../sequencer/bundle.ts'
import { validate, type Project } from '../sequencer/library.ts'
import { lengthOf, type Track } from '../sequencer/pattern.ts'

const clean=(name:string)=>name.replace(/[\u0000-\u001f\u007f-\u009f\u2028-\u202e\u2066-\u2069]/g,' ').trim()
function filename(pad:string,name:string) {
  const safe=name.normalize('NFKD').replace(/[^a-z0-9]+/gi,'-').replace(/^-+|-+$/g,'').slice(0,32)
  return 'samples/'+pad.replace('.','-dot').replace('Enter','-enter')+'_'+(safe||'sound')+'.wav'
}

function describeRow(track:Track,length:number) {
  const {source,level,tune,pan,attack,release,choke,gated,tone}=track.instrument
  const steps=track.steps.slice(0,length).flatMap((h,i)=>h?[{
    step:i+1,velocity:h.velocity,chancePercent:h.probability,gatePercent:h.duration,...(h.ticks?{localGateTicks:h.ticks}:{}),
  }]:[])
  return {pad:address(track.note),midiNote:track.note,track:clean(track.name),source,
    mute:track.mute,solo:track.solo,settings:{level,tune,pan,attack,release,choke,gated,...(tone?{tone}:{})},steps}
}

export async function manualExchange(project:Project,fetchFile:(ref:Revision)=>Promise<ArrayBuffer>=assetFile) {
  const doc=validate(structuredClone(project))
  const p=doc.pattern
  const files=new Map<string,Uint8Array<ArrayBuffer>>()
  const warnings=[
    'This package contains editable kit audio and a pattern reference. It cannot install a native project.',
    'WAVs include clip trim, fades and gain. Track level, tuning, pan, envelopes, choke, filter and drive are separate Studio settings.',
    'Recheck levels and playback modes. Chance, swing and gates may sound different on hardware. Only the active loop is listed.',
    'Pad labels are intended destinations. Numbers in names are source labels. No free device slots have been checked.',
  ]
  const rows=p.tracks.map(t=>describeRow(t,lengthOf(p)))
  const samples=[]
  let bytes=0
  for(const [i,t] of p.tracks.entries()) {
    const row=rows[i], clip=t.instrument.clip
    if(t.instrument.source!=='sample' || !clip) {
      warnings.push(row.pad+' · '+row.track+' uses '+row.source+'. No WAV included. Choose an existing sound or assign a local sample before export.')
      continue
    }
    try {
      const {sound,edit}=await decodeRevision(clip,await fetchFile(clip))
      const edited=render(sound,edit)
      if(edited.peak>1) throw Error('Reduce sample gain before export.')
      const {wav,rate,frames,channels}=deviceWave(edited)
      const file=filename(row.pad,clip.name)
      bytes+=wav.byteLength
      if(bytes>maxBundle) throw Error('Manual ZIP exceeds 128 MiB. Select a smaller kit.')
      files.set(file,new Uint8Array(wav))
      samples.push({pad:row.pad,name:clean(clip.name),file,sourceRate:sound.rate,rate,channels,frames,bytes:wav.byteLength})
    } catch(error) {throw Error(row.pad+' · '+String(error))}
  }
  if(!samples.length) throw Error('Assign a local sample to a track or open Night shift first. MIDI and preview voices have no sample WAV.')
  const title=clean(p.name)
  const tempo=p.bpm+' BPM | '+p.bars+' bar(s) | 4/4 | swing '+p.swing+'%'
  const manifest={format:'KO Studio manual exchange',version:1,origin:'Local Studio project',title,
    bpm:p.bpm,swingPercent:p.swing,bars:p.bars,meter:'4/4',stepsPerBar:16,ticksPerQuarter:96,seed:doc.seed,
    midiChannel:doc.prefs.channel,encoding:'PCM16 LE',wavBytes:bytes,samples,rows,warnings}
  const text=(key:string,lines:string[])=>files.set(key,new TextEncoder().encode(lines.join('\n')+'\n'))
  text('manifest.json',[JSON.stringify(manifest,null,2)])
  text('pattern.txt',[
    title,tempo,'Each block is one beat. X is a programmed hit. A dot is a rest.',
    'Step numbers start at 1 across the whole loop. Mute and solo are listed, including silent rows.',
    'Gate percentages use the swung step. Local tick gates take precedence at 96 ticks per quarter.',
    ...rows.flatMap(row=>{
      const active=new Set(row.steps.map(s=>s.step))
      const grid=Array.from({length:p.bars},(_,bar)=>{
        const steps=Array.from({length:16},(_,i)=>active.has(bar*16+i+1)?'X':'.').join('')
        return 'Bar '+(bar+1)+'    '+steps.match(/.{4}/g)!.join(' ')
      })
      return ['',row.pad+' | '+row.track+' | '+row.source+(row.mute?' | muted':'')+(row.solo?' | solo':''),
        ...grid,...row.steps.map(s=>'  '+s.step+'   velocity '+s.velocity+'   chance '+s.chancePercent+'%   gate '+
          (s.localGateTicks===undefined?s.gatePercent+'%':s.localGateTicks+' ticks'))]
    }),
  ])
  text('README.txt',[
    'KO STUDIO   /   EP-133   /   MANUAL EXCHANGE',title,tempo,'',
    'For later use only after separate approval for device changes. This ZIP is a local export.',
    '1. Unzip on the Mac. Review this sheet and pattern.txt. Keep the Studio project as your original.',
    '2. Proceed only with a stable sampler, a verified official backup and an approved destination. Close Studio MIDI and other USB music tools.',
    '3. Open https://teenage.engineering/apps/ep-sample-tool/ and check the connected model, active project and free space.',
    '4. Only use confirmed empty sample slots and approved unused pads. Stop on conflicts, low space or errors. Never restore this ZIP.',
    '5. Drag one WAV at a time from samples into the official sound library. Check the resulting slot and write it below.',
    '6. Drag that library sound to the indicated pad in the approved project. Audition quietly and confirm the mapping. Repeat for each file.',
    '7. The tool installs sounds only in this workflow. Recreate the beat separately using pattern.txt after recording approval.',
    '8. When the tool is idle, close it. Check standalone playback on normal independent power after disconnecting USB.',
    '',samples.length+' WAV files | '+bytes+' bytes before device allocation | PCM16',
    ...samples.map(s=>'[   ] slot ____   '+s.pad+'   '+s.name+'   '+s.file+'   '+s.channels+'ch '+s.rate+' Hz'+
      (s.rate===s.sourceRate?'':' (from '+s.sourceRate+' Hz)')),
    '','Compatibility',...warnings.map(w=>'- '+w),'',
    'See manifest.json for pad notes, the complete grid and Studio settings. Keep this package private if it contains licensed or personal sounds.',
  ])
  return {file:storeZip(files,maxBundle),manifest}
}
