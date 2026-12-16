import { test } from 'node:test'
import assert from 'node:assert/strict'
import { banks, byNote, isEP133, pads } from '../src/midi/profile.ts'
import { decode, hex, notePacket } from '../src/midi/codec.ts'

test('all pads match TE §14.2, including the non-numeric bottom row', () => {
  // Explicit fixtures in physical reading order independent of profile arithmetic.
  const fixture = {
    A: [45,46,47,42,43,44,39,40,41,36,37,38],
    B: [57,58,59,54,55,56,51,52,53,48,49,50],
    C: [69,70,71,66,67,68,63,64,65,60,61,62],
    D: [81,82,83,78,79,80,75,76,77,72,73,74],
  }
  assert.equal(pads.length, 48)
  assert.equal(byNote.size, 48)
  for (const { group, pads } of banks) {
    assert.deepEqual(pads.map(p => p.key), ['7','8','9','4','5','6','1','2','3','.','0','Enter'])
    assert.deepEqual(pads.map(p => p.note), fixture[group])
  }
  assert.equal(byNote.get(36)?.pitch, 'C2')
  assert.equal(byNote.get(60)?.pitch, 'C4')
  assert.equal(byNote.get(82)?.pitch, 'A#5')
})

test('device recognition tolerates separators but excludes lookalikes', () => {
  for (const name of ['EP-133', 'TE ep133 MIDI', 'EP 133', 'EP–133']) assert.ok(isEP133(name))
  for (const name of ['EP-1330', 'EP-1320', null, 'MYEP133']) assert.ok(!isEP133(name))
})

test('all valid pads round trip over every MIDI channel', () => {
  for (const pad of pads) {
    for (let ch = 1; ch <= 16; ch++) {
      const bytes = notePacket(true, ch, pad.note, 127)
      assert.deepEqual(bytes, [0x8f + ch, pad.note, 127])
      assert.equal(decode(bytes).channel, ch)
      assert.equal(decode(bytes).gate, 'on')
      assert.deepEqual(notePacket(false, ch, pad.note, 1), [0x7f + ch, pad.note, 0])
    }
  }
})

test('outgoing codec rejects out-of-profile notes and unsafe values', () => {
  for (const bad of [0, 17, 1.5, NaN]) assert.throws(() => notePacket(true, bad, 36, 1))
  for (const bad of [-1, 0, 35, 84, 127, 40.1]) assert.throws(() => notePacket(true, 1, bad, 1))
  for (const bad of [-1, 0, 128, 3.4, Infinity]) assert.throws(() => notePacket(true, 1, 36, bad))
})

test('decode notes, zero velocity releases, other channel traffic and realtime', () => {
  assert.equal(decode([0x90, 36, 0]).gate, 'off')
  assert.equal(decode([0x8f, 127, 80]).velocity, 80)
  assert.equal(decode([0xbd, 64, 100]).detail, 'CC 64 / 100')
  assert.equal(decode([0xc0, 0]).label, 'Program change')
  assert.equal(decode([0xe0, 0, 64]).detail, '0')
  assert.equal(decode([0xf8]).label, 'Clock')
  assert.equal(decode([0xfa]).label, 'Start')
  assert.equal(decode([0xfc]).label, 'Stop')
  assert.equal(hex(new Uint8Array([0x90, 36, 3])), '90 24 03')
  for (const bytes of [[], [0x90], [0x80, 45], [0x7f, 3, 1], [0x90, 128, 50]]) {
    assert.equal(decode(bytes).label, 'Invalid')
  }
})
