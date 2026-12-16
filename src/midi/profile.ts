// EP-133 guide §14.2. The note order runs from the bottom row upwards.
export const groups = ['A', 'B', 'C', 'D'] as const
export type Group = (typeof groups)[number]
const keys = ['.', '0', 'Enter', '1', '2', '3', '4', '5', '6', '7', '8', '9'] as const
const displayOrder = [9, 10, 11, 6, 7, 8, 3, 4, 5, 0, 1, 2]
const pitches = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

export function noteName(note: number) {
  return pitches[note % 12] + (Math.floor(note / 12) - 1)
}

export const banks = groups.map((group, index) => {
  const first = 36 + index * 12
  const pads = displayOrder.map(offset => ({
    group, key: keys[offset], note: first + offset, pitch: noteName(first + offset),
  }))
  return { group, first, pads }
})

export type Pad = (typeof banks)[number]['pads'][number]
export const pads = banks.flatMap(bank => bank.pads)
export const byNote = new Map(pads.map(pad => [pad.note, pad]))

export function isEP133(name: string | null) {
  return /\bEP[\s\-–_]*133\b/i.test(name ?? '')
}
