import { instrument, type Instrument } from './instrument.ts'
import { byNote } from '../midi/profile.ts'
import { stepsPerBar } from './timing.ts'

export interface Hit { velocity: number, probability: number, duration: number, ticks?: number }

// Native local gates are in 96 PPQN, independent of shuffled step length.
// The percent gate remains the bounded fallback for MIDI and older edits.
export function localGate(h:Hit,duration:number,straight:number) {
  return h.ticks===undefined?duration*h.duration/100:straight*h.ticks/24
}
export type Voice = 'Kick' | 'Clap' | 'Open hat' | 'Closed hat' | 'Perc' | 'Tom'
export const voices: Voice[] = ['Kick','Clap','Open hat','Closed hat','Perc','Tom']
export interface Track {
  id:string
  instrument:Instrument
  name: string
  voice: Voice
  note: number
  mute: boolean
  solo: boolean
  steps: (Hit | null)[]
}
export interface Pattern {
  id:string
  name: string
  bpm: number
  swing: number
  bars: number
  tracks: Track[]
}
export const lengthOf = (p: Pattern) => p.bars * stepsPerBar
export const hit = (velocity = 100): Hit => ({ velocity, probability: 100, duration: 60 })

export function track(note: number, voice: Voice, positions: number[] = [], velocity = 100): Track {
  return { id:crypto.randomUUID(), instrument:instrument(), note, voice, name: voice, mute: false, solo: false,
    steps: Array.from({length:64}, (_,i) => positions.includes(i+1) ? hit(velocity) : null) }
}

export function activeTracks(pattern: Pattern, index: number, random = Math.random) {
  const solo = pattern.tracks.some(t => t.solo)
  return pattern.tracks.flatMap(t => {
    const h = t.steps[index]
    if (t.mute || solo && !t.solo || !h || h.probability === 0 ||
      h.probability < 100 && random() * 100 >= h.probability) return []
    return [{ track: t, ...h }]
  })
}

export function record(pattern: Pattern, index: number, note: number, velocity: number) {
  if (!byNote.has(note) || index < 0 || index >= lengthOf(pattern)) return
  let row = pattern.tracks.find(t => t.note === note)
  if (!row) {
    if (pattern.tracks.length >= 48) return
    const pad = byNote.get(note)!
    row = track(note,'Perc')
    row.name = pad.group + ' ' + pad.key
    pattern.tracks.push(row)
  }
  row.steps[index] = hit(velocity)
}

export function extend(pattern: Pattern, bars: number) {
  // Hidden bars survive shortening. New bars copy bar one until edited.
  for (const row of pattern.tracks) {
    for (let bar = pattern.bars; bar < bars; bar++) {
      const start = bar * stepsPerBar
      if (!row.steps.slice(start, start + stepsPerBar).some(Boolean)) {
        row.steps.splice(start, stepsPerBar, ...structuredClone(row.steps.slice(0, stepsPerBar)))
      }
    }
  }
  pattern.bars = bars
}

const four = [1,5,9,13]
const back = [5,13]
const off = [3,7,11,15]
type Recipe = [string, number, number, number[][], string]
const recipes: Recipe[] = [
  ['Classic house',126,50,[four,back,off,[],[],[]],'Four steady kicks, backbeats on two and four, open hats between kicks.'],
  ['Deep house',121,57,[four,back,[3,11,15],[2,4,8,10,14,16],[6,12],[]],'Soft hats and delayed subdivisions leave space around the backbeat.'],
  ['Tech house',128,55,[four,back,off,[2,6,8,12,14],[4,7,10,16],[11]],'Short syncopated percussion answers the clap.'],
  ['Minimal techno',130,51,[four,[13],[7,15],[3,6,9,12,15],[4,10],[]],'A repeating three-step accent shifts against the four beats.'],
  ['Driving techno',136,50,[four,back,off,[2,4,6,8,10,12,14,16],[6,11,14],[4,12]],'Even hats and low pickups build momentum into the downbeat.'],
  ['Hard techno',148,50,[[1,5,9,13,16],back,off,[2,4,6,8,10,12,14,16],[5,8,13,15],[3,7,11,15]],'Extra kick pickup, layered backbeats and a fast offbeat pulse.'],
]
export const presets = recipes.map(([name,bpm,swing,parts,description]) => ({ name, description, create(): Pattern {
  return { id:crypto.randomUUID(), name, bpm, swing, bars: 1, tracks: voices.map((voice,i) =>
    track(39 + i, voice, parts[i], [110,100,83,62,72,80][i])) }
}}))
