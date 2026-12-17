import { expect, test, type Page } from '@playwright/test'
import { greeting, identity } from '../tests/identity-fixture.ts'

type Scenario = 'ok' | 'ambiguous' | 'vendor' | 'denied' | 'ordinary' | 'busy' | 'wrong' | 'stale' |
  'lost' | 'silent' | 'pending' | 'opening' | 'send-error'

declare global {
  interface Window {
    sampler: {
      requests: MIDIOptions[]
      sent: number[][]
      resume: () => void
      closed: () => boolean
    }
  }
}

async function setup(page: Page, scenario: Scenario = 'ok') {
  await page.addInitScript(({ scenario, identity, frame }) => {
    const pending = Promise.withResolvers<void>()
    const port = (id: string) => ({
      id, name: 'EP-133', state: 'connected', connection: 'closed',
      manufacturer: scenario === 'vendor' ? 'unrelated' : 'teenage engineering',
      async open() {
        if (scenario === 'opening') await pending.promise
        this.connection = 'open'
        access.onstatechange?.()
      },
      async close() { this.connection = 'closed'; access.onstatechange?.() },
    })
    const input = { ...port('in'), onmidimessage: null as null | ((e: { data: Uint8Array }) => void) }
    const emit = (bytes: number[]) => input.onmidimessage?.({ data: new Uint8Array(bytes) })
    const output = { ...port('out'), send(bytes: number[]) {
      window.sampler.sent.push(Array.from(bytes))
      if (scenario === 'send-error') throw Error('PRIVATE_UNIT')
      queueMicrotask(() => {
        emit([248])
        if (scenario === 'silent') return
        if (scenario === 'lost') {
          input.state = 'disconnected'
          access.onstatechange?.()
          input.state = 'connected'
          access.onstatechange?.()
        }
        if (bytes[1] === 126) {
          if (scenario === 'wrong') identity[10] = 3
          emit(identity)
        } else {
          frame[6] = bytes[6] - 64
          frame[7] = scenario === 'stale' ? bytes[7] ^ 1 : bytes[7]
          emit(frame)
        }
      })
    } }
    const access = {
      inputs: new Map([['in', input]]), outputs: new Map([['out', output]]),
      sysexEnabled: scenario !== 'ordinary', onstatechange: null as (() => void) | null,
    }
    if (scenario === 'ambiguous') access.outputs.set('other', { ...output, id: 'other' })
    if (scenario === 'busy') input.connection = 'open'
    window.sampler = {
      requests: [], sent: [], resume: pending.resolve,
      closed: () => !input.onmidimessage && !access.onstatechange &&
        input.connection === 'closed' && output.connection === 'closed',
    }
    Object.defineProperty(navigator, 'requestMIDIAccess', {
      value: async (options: MIDIOptions) => {
        window.sampler.requests.push(options)
        if (scenario === 'denied') throw new DOMException('PRIVATE_UNIT', 'NotAllowedError')
        if (scenario === 'pending') await pending.promise
        return access
      },
    })
  }, { scenario, identity, frame: [...greeting()] })
  await page.goto('/')
  await page.getByRole('button', { name: 'Device', exact: true }).click()
}

const screen = (page: Page) => page.locator('.firmware-screen')
const confirm = (page: Page) => page.getByRole('checkbox', { name: /Sampler stopped/ })
const check = (page: Page) => page.getByRole('button', { name: 'Check firmware' })
const sent = (page: Page) => page.evaluate(() => window.sampler.sent)
const requests = (page: Page) => page.evaluate(() => window.sampler.requests)
const closed = (page: Page) => page.evaluate(() => window.sampler.closed())
async function start(page: Page) {
  await confirm(page).check()
  await check(page).click()
}

test('separate, one-shot check sends exactly two inquiries, closes both ports and forgets the snapshot on exit', async ({ page }) => {
  await setup(page)
  await expect(check(page)).toBeDisabled()
  expect(await requests(page)).toEqual([])
  await start(page)
  await expect(screen(page)).toContainText('EP-133 · OS 3.7.9')
  await expect(screen(page)).toContainText('normal mode · SW 3.7.9')
  await expect(page.locator('body')).not.toContainText('PRIVATE_UNIT')
  expect(await requests(page)).toEqual([{ sysex:true }])
  const packets = await sent(page)
  expect(packets).toHaveLength(2)
  expect(packets[0]).toEqual([240,126,127,6,1,247])
  const [, , , , , , hi, lo] = packets[1]
  expect(packets[1]).toEqual([240,0,32,118,51,64,hi,lo,1,247])
  expect(hi).toBeGreaterThanOrEqual(96)
  expect(hi).toBeLessThan(128)
  expect(lo).toBeLessThan(128)
  expect((hi - 96) * 128 + lo).toBeGreaterThan(0)
  expect(await closed(page)).toBe(true)
  await expect(check(page)).toBeDisabled()
  await expect(page.getByText('Waiting for MIDI events')).toBeVisible()
  for (const width of [390, 860, 1420]) {
    await page.setViewportSize({ width, height: 900 })
    expect(await page.locator('.discovery').evaluate(e => e.scrollWidth <= e.clientWidth)).toBe(true)
  }
  await page.getByRole('button', { name:'Device', exact:true }).click()
  await page.getByRole('button', { name:'Device', exact:true }).click()
  await expect(screen(page)).toContainText('unchecked')
  await page.getByRole('button', { name:'Connect MIDI' }).click()
  await expect(page.getByRole('status')).toHaveText('Connected')
  await expect(check(page)).toBeDisabled()
  expect(await requests(page)).toEqual([{ sysex:true }, { sysex:false }])
  expect(await sent(page)).toHaveLength(2)
})

for (const [scenario, message, count] of [
  ['ambiguous', 'Connect one', 0], ['busy', 'Connect one', 0], ['vendor', 'Connect one', 0],
  ['denied', 'access blocked', 0], ['ordinary', 'permission is required', 0],
  ['wrong', 'Unexpected MIDI identity', 1], ['stale', 'Unexpected or declined', 2],
  ['lost', 'connection changed', 1], ['silent', 'timed out', 1], ['send-error', 'port unavailable', 1],
] as const) {
  test('stops without retry or disclosure on ' + scenario, async ({ page }) => {
    await setup(page, scenario)
    await start(page)
    await expect(screen(page)).toContainText(message)
    await expect(page.locator('body')).not.toContainText('PRIVATE_UNIT')
    await expect(check(page)).toBeDisabled()
    expect(await sent(page)).toHaveLength(count)
    if (scenario !== 'busy') expect(await closed(page)).toBe(true)
  })
}

for (const scenario of ['pending', 'opening', 'silent'] as const) {
  test('cancel during ' + scenario + ' cannot advance the protocol', async ({ page }) => {
    await setup(page, scenario)
    await start(page)
    await expect.poll(() => requests(page)).toHaveLength(1)
    await expect(page.getByRole('button', { name:'Connect MIDI' })).toBeDisabled()
    if (scenario === 'silent') {
      await expect.poll(() => sent(page)).toHaveLength(1)
      await page.getByRole('button', { name:'Sequencer', exact:true }).click()
    } else {
      await page.getByRole('button', { name:'Cancel check' }).click()
      await expect(screen(page)).toContainText('cancelled')
    }
    await page.evaluate(async () => { window.sampler.resume(); await new Promise(resolve => setTimeout(resolve, 0)) })
    await expect.poll(() => closed(page)).toBe(true)
    expect(await sent(page)).toHaveLength(scenario === 'silent' ? 1 : 0)
  })
}

test('a music session in another tab blocks discovery until disconnected', async ({ context, page }) => {
  await setup(page)
  await page.getByRole('button', { name:'Connect MIDI' }).click()
  await expect(page.getByRole('status')).toHaveText('Connected')
  const other = await context.newPage()
  await setup(other)
  await start(other)
  await expect(screen(other)).toContainText('MIDI is busy')
  expect(await requests(other)).toEqual([])
  await page.getByRole('button', { name:'Disconnect', exact:true }).click()
  await other.bringToFront()
  await start(other)
  await expect(screen(other)).toContainText('OS 3.7.9')
})

test('exclusive discovery rejects music and other checks, and releases ownership on Escape', async ({ context, page }) => {
  const other = await context.newPage()
  await setup(other)
  await setup(page, 'pending')
  await page.bringToFront()
  await start(page)
  await expect.poll(() => requests(page)).toHaveLength(1)
  await other.getByRole('button', { name:'Connect MIDI' }).click()
  await expect(other.getByText(/Firmware check in progress/)).toBeVisible()
  await start(other)
  await expect(screen(other)).toContainText('MIDI is busy')
  expect(await requests(other)).toEqual([])
  await page.keyboard.press('Escape')
  await expect(screen(page)).toContainText('cancelled')
  await page.evaluate(() => window.sampler.resume())
  await start(other)
  await expect(screen(other)).toContainText('OS 3.7.9')
  expect(await sent(page)).toEqual([])
})

test('hiding the page during a read discards the session and does not retry', async ({ page }) => {
  await setup(page, 'silent')
  await start(page)
  await expect.poll(() => sent(page)).toHaveLength(1)
  await page.evaluate(() => {
    for (const hidden of [true, false]) {
      Object.defineProperty(document, 'hidden', { value:hidden, configurable:true })
      document.dispatchEvent(new Event('visibilitychange'))
    }
  })
  await expect(screen(page)).toContainText('cancelled')
  await expect(check(page)).toBeDisabled()
  expect(await closed(page)).toBe(true)
  expect(await sent(page)).toHaveLength(1)
})

test('released Device page has no FILE action, including after a successful identity check', async ({ page }) => {
  await setup(page)
  await expect(page.getByText('Live inventory paused.')).toBeVisible()
  await expect(page.getByRole('button', {name:/inventory/i})).toHaveCount(0)
  await start(page)
  await expect(screen(page)).toContainText('Session closed')
  await expect(page.getByRole('button', {name:/inventory/i})).toHaveCount(0)
  expect(await sent(page)).toHaveLength(2)
  expect(await closed(page)).toBe(true)
})
