import type { Sound } from './wave.ts'

// All boundaries and fade lengths are in source frames. End is exclusive.
export interface Edit {
  start: number
  end: number
  fadeIn: number
  fadeOut: number
  gain: number
}

export function original(sound:Sound): Edit {
  return {start:0,end:sound.channels[0].length,fadeIn:0,fadeOut:0,gain:0}
}

export function sameEdit(a:Edit,b:Edit) {
  return a.start===b.start && a.end===b.end && a.fadeIn===b.fadeIn && a.fadeOut===b.fadeOut && a.gain===b.gain
}

export function validateEdit(sound:Sound, edit:Edit) {
  validateBounds(sound.channels[0].length,edit)
}

export function validateBounds(frames:number,edit:Edit) {
  const {start,end,fadeIn,fadeOut,gain} = edit
  if (Object.keys(edit).length !== 5 || ![start,end,fadeIn,fadeOut].every(Number.isInteger) ||
      start < 0 || end > frames || end <= start ||
      Math.min(fadeIn,fadeOut) < 0 || fadeIn+fadeOut >= end-start ||
      !Number.isFinite(gain) || gain < -60 || gain > 60)
    throw Error('Invalid sample edit.')
}

export function trim(edit:Edit, start:number, end:number): Edit {
  const available = end-start-1
  const scale = Math.min(1,available/Math.max(1,edit.fadeIn+edit.fadeOut))
  return {...edit,start,end,fadeIn:Math.floor(edit.fadeIn*scale),fadeOut:Math.floor(edit.fadeOut*scale)}
}

export const decibels = (linear:number) => 20*Math.log10(linear)

export function render(sound:Sound, edit:Edit) {
  validateEdit(sound,edit)
  const {start,end,fadeIn,fadeOut,gain} = edit
  const length = end-start, scale = 10**(gain/20)
  let peak = 0
  const channels = sound.channels.map(input => {
    const out = new Float32Array(length)
    for (let i=0; i<length; i++) {
      const remaining = length-i-1
      const envelope = i < fadeIn ? i/fadeIn : remaining < fadeOut ? remaining/fadeOut : 1
      out[i] = input[start+i]*scale*envelope
      peak = Math.max(peak,Math.abs(out[i]))
    }
    return out
  })
  return {channels,rate:sound.rate,peak}
}

// One common gain preserves the balance between channels.
export function normalise(edit:Edit, peak:number): Edit {
  if (!peak) throw Error('The selection is silent.')
  const gain = edit.gain - 1 - decibels(peak)
  if (gain > 60) throw Error('Selection too quiet for safe normalisation.')
  return {...edit,gain}
}

export function offsetMs(rate:number, left:number, right:number) {
  return (right-left)*1000/rate
}
