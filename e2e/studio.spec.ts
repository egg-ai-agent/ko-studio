import { expect, test, type Page } from '@playwright/test'

declare global {
  interface Window {
    device: {
      requests: MIDIOptions[]
      sent: number[][]
      receive: (bytes: number[]) => void
      plug: (plugged: boolean) => void
    }
  }
}

// The suite replaces the API before loading KO Studio. It never opens a real port.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const endpoint = (id: string) => ({
      id, name: 'EP-133', connection: 'closed', state: 'connected',
      onmidimessage: null as null | ((event: { data: Uint8Array, timeStamp: number }) => void),
      async open() { this.connection = 'open'; access.onstatechange?.() },
      async close() { this.connection = 'closed'; queueMicrotask(() => access.onstatechange?.()) },
    })
    const input = endpoint('source')
    const output = { ...endpoint('destination'), send(bytes: number[]) { window.device.sent.push(bytes) } }
    const access = {
      inputs: new Map([[input.id, input]]),
      outputs: new Map([[output.id, output]]),
      onstatechange: null as (() => void) | null,
    }
    window.device = {
      requests: [], sent: [],
      receive(bytes) { input.onmidimessage?.({ data: new Uint8Array(bytes), timeStamp: performance.now() }) },
      plug(plugged) {
        input.state = output.state = plugged ? 'connected' : 'disconnected'
        access.onstatechange?.()
      },
    }
    Object.defineProperty(navigator, 'requestMIDIAccess', {
      configurable: true,
      value: async (options: MIDIOptions) => {
        window.device.requests.push(options)
        return access
      },
    })
  })
  await page.goto('/')
})

async function connect(page: Page) {
  await page.getByRole('button', { name: 'Connect MIDI' }).click()
  await expect(page.getByRole('status')).toHaveText('Connected')
  expect(await page.evaluate(() => window.device.requests)).toEqual([{ sysex: false }])
}

test('local preview plays every bank, changes labels and does not request access', async ({ page }) => {
  await expect(page.locator('.pad')).toHaveCount(48)
  await page.getByRole('button', { name: 'Numbers' }).click()
  await expect(page.locator('[data-note="45"] small')).toHaveText('45')
  for (const note of [36, 50, 66, 83]) await page.locator('[data-note="' + note + '"]').click()
  await expect(page.locator('.SIM')).toHaveCount(8)
  await expect(page.getByText('90 53 64')).toBeVisible()
  expect(await page.evaluate(() => window.device.requests)).toHaveLength(0)
  await page.getByRole('button', { name: 'Quick guide' }).click()
  await page.keyboard.press('1')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.locator('.SIM')).toHaveCount(8)
})

test('realistic input highlights the mapped pad with no echo and monitor controls affect display only', async ({ page }) => {
  await connect(page)
  const pad = page.locator('[data-note="45"]')
  await page.evaluate(() => window.device.receive([0x90, 45, 100]))
  await expect(pad).toHaveClass(/held/)
  await expect(page.getByText('90 2D 64')).toBeVisible()
  await page.getByRole('button', { name: 'Pause' }).click()
  await page.evaluate(() => window.device.receive([0x90, 45, 0]))
  await expect(pad).not.toHaveClass(/held/)
  await expect(page.getByText('Note off')).toHaveCount(0)
  await page.getByRole('button', { name: 'Resume' }).click()
  await expect(page.getByText('Note off')).toBeVisible()
  await page.getByLabel('Filter events').selectOption('OUT')
  await expect(page.getByText('No matching events')).toBeVisible()
  await page.getByRole('button', { name: 'Clear' }).click()
  await page.getByLabel('Filter events').selectOption('')
  await expect(page.getByText('Waiting for MIDI events')).toBeVisible()
  expect(await page.evaluate(() => window.device.sent)).toEqual([])
})

test('48 clickable pads emit exactly 48 ordered pairs on the selected output channel', async ({ page }) => {
  await connect(page)
  await page.getByRole('slider', { name: 'Channel' }).press('End')
  await page.getByRole('slider', { name: 'Velocity' }).press('Home')
  const expected = []
  for (let note = 36; note <= 83; note++) {
    await page.locator('[data-note="' + note + '"]').click()
    expected.push([0x9f, note, 1], [0x8f, note, 0])
  }
  expect(await page.evaluate(() => window.device.sent)).toEqual(expected)
})

test('group switching, key repeats, loss of focus and unplugging cannot replay held notes', async ({ page }) => {
  await connect(page)
  await page.keyboard.press('d')
  await page.keyboard.down('9')
  await page.keyboard.down('9')
  await page.keyboard.press('a')
  await page.keyboard.up('9')
  await page.keyboard.down('1')
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await page.keyboard.up('1')
  await page.evaluate(() => window.device.plug(false))
  await expect(page.getByRole('status')).toHaveText('Waiting for MIDI')
  await page.keyboard.press('0')
  await expect(page.locator('.SIM')).toHaveCount(2)
  await page.evaluate(() => window.device.plug(true))
  await expect(page.getByRole('status')).toHaveText('Connected')
  await page.keyboard.press('2')
  await page.getByRole('button', { name: 'Disconnect' }).click()
  await expect(page.getByRole('status')).toHaveText('Disconnected')
  await page.evaluate(() => window.device.receive([0x90, 45, 100]))
  expect(await page.evaluate(() => window.device.sent)).toEqual([
    [0x90,83,100],[0x80,83,0], [0x90,39,100],[0x80,39,0], [0x90,40,100],[0x80,40,0],
  ])
  await expect(page.locator('.held')).toHaveCount(0)
})

test('unsupported browser and blocked permission retain preview with guidance', async ({ page }) => {
  await page.evaluate(() => Object.defineProperty(navigator, 'requestMIDIAccess', {value: undefined}))
  await page.getByRole('button', { name: 'Connect MIDI' }).click()
  await expect(page.getByRole('alert')).toContainText('desktop Chrome')
  await page.evaluate(() => Object.defineProperty(navigator, 'requestMIDIAccess', {
    value: async () => { throw new DOMException('', 'NotAllowedError') },
  }))
  await page.getByRole('button', { name: 'Connect MIDI' }).click()
  await expect(page.getByRole('alert')).toContainText('blocked')
  await page.locator('[data-note="71"]').click()
  await expect(page.locator('.SIM')).toHaveCount(2)
})

test('touch layout fits narrow screens and sends one pair per tap', async ({ browser }) => {
  // Use a separate mobile context with the MIDI API completely removed.
  const page = await browser.newPage({ viewport: { width: 360, height: 780 }, hasTouch: true })
  await page.addInitScript(() => Object.defineProperty(navigator, 'requestMIDIAccess', { value: undefined }))
  await page.goto('/')
  await page.locator('[data-note="74"]').tap()
  await expect(page.locator('.SIM')).toHaveCount(2)
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(360)
  await page.close()
})

test('Enter plays a pad after clicking Connect and focused pad keys do not double-trigger', async ({ page }) => {
  await connect(page)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('status')).toHaveText('Connected')
  const pad = page.locator('[data-note="45"]')
  await pad.press('Space')
  await pad.press('Enter')
  expect(await page.evaluate(() => window.device.sent)).toEqual([
    [0x90,38,100],[0x80,38,0], [0x90,45,100],[0x80,45,0], [0x90,45,100],[0x80,45,0],
  ])
})

test('pointer capture releases outside the pad and Esc releases a held chord on its original channel', async ({ page }) => {
  await connect(page)
  const pad = page.locator('[data-note="36"]')
  await pad.hover()
  await page.mouse.down()
  await expect(pad).toHaveClass(/held/)
  await page.mouse.move(2, 2)
  await page.mouse.up()
  await expect(pad).not.toHaveClass(/held/)
  await page.keyboard.down('5')
  await page.keyboard.down('7')
  await page.getByRole('slider', { name: 'Channel' }).press('ArrowRight')
  await page.keyboard.press('Escape')
  await page.keyboard.up('5')
  await page.keyboard.up('7')
  await page.keyboard.press('9')
  expect(await page.evaluate(() => window.device.sent)).toEqual([
    [0x90,36,100],[0x80,36,0], [0x90,43,100],[0x90,45,100],
    [0x80,43,0],[0x80,45,0], [0x91,47,100],[0x81,47,0],
  ])
})
