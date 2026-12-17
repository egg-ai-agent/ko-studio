import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkIdentity, firmwareInquiry, identityInquiry, readFirmware } from '../src/device/identity.ts'
import { identity, greeting, metadata } from './identity-fixture.ts'

test('only universal identity and empty metadata inquiries are encoded', () => {
  assert.deepEqual(identityInquiry, [240,126,127,6,1,247])
  assert.deepEqual(firmwareInquiry(1), [240,0,32,118,51,64,96,1,1,247])
  assert.deepEqual(firmwareInquiry(4095), [240,0,32,118,51,64,127,127,1,247])
  for (const id of [NaN, 0, -1, 1.1, 4096]) assert.throws(() => firmwareInquiry(id))
})

test('only the measured EP-133 identity advances, regardless of revision bytes', () => {
  const bytes = new Uint8Array(identity)
  checkIdentity(bytes)
  checkIdentity(bytes.with(15, 52))
  for (let i = 0; i < bytes.length; i++) {
    if (i < 12 || i > 15) assert.throws(() => checkIdentity(bytes.with(i, bytes[i] ^ 1)))
  }
  assert.throws(() => checkIdentity(bytes.with(12, 128)))
  assert.throws(() => checkIdentity(bytes.slice(1)))
})

test('matched normal-mode firmware returns only public fields, even with padded data', () => {
  for (const id of [1, 127, 128, 4095]) {
    assert.deepEqual(readFirmware(greeting(metadata + 'base_sku:TE032AS001;\0\0', id), id),
      { product: 'EP-133', sku: 'TE032AS001', mode: 'normal', os: '3.7.9', software: '3.7.9' })
  }
})

test('reply IDs, framing, status, size and packing must be valid', () => {
  const valid = greeting()
  assert.throws(() => readFirmware(valid, 258))
  for (const i of [0,1,2,3,4,5,6,7,8,9,-1]) assert.throws(() => readFirmware(valid.with(i, valid.at(i)! ^ 1), 257))
  for (const invalid of [valid.with(10, 1), valid.with(11, 240), greeting(metadata + 'x'.repeat(1024)),
    new Uint8Array([...greeting(metadata.padEnd(105)).slice(0, -1), 0, 247])])
    assert.throws(() => readFirmware(invalid, 257))
})

test('ambiguous, unsupported or unsafe metadata never yields a version', () => {
  for (const value of [
    metadata.replace('EP-133', 'EP-132'), metadata.replace('001', '002'), metadata + 'base_sku:OTHER;',
    metadata.replace('normal', 'update'), metadata.replace('sw_version', 'other'),
    metadata + 'os_version:3.7.9;', metadata.replace('3.7.9', '3.7.8'), metadata.replaceAll('3.7.9', 'invalid'),
    metadata + 'other:\0hidden;', metadata + 'other:é;',
  ]) assert.throws(() => readFirmware(greeting(value), 257), error => !String(error).includes('PRIVATE_UNIT'))
})
