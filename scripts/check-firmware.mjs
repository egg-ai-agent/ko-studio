// Optional hardware verification only. Never part of npm run check.
import { chromium } from '@playwright/test'
import { access } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

if (process.argv.length !== 3 || process.argv[2] !== '--ready') {
  console.error('Stop playback, recording and sampling. Close other MIDI tools and disconnect Studio MIDI. Run with --ready to send identity and firmware inquiries only.')
  process.exit(1)
}
const build = new URL('../dist/', import.meta.url)
await access(new URL('index.html', build))
const origin = 'http://127.0.0.1:4196'
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const context = await browser.newContext({ serviceWorkers: 'block' })
  // Use only the local production build. No live server or external requests.
  await context.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin !== origin || !/^\/(?:ko\.svg|assets\/[\w.-]+\.(?:js|css))?$/.test(url.pathname))
      return route.abort()
    return route.fulfill({ path: fileURLToPath(new URL(url.pathname.slice(1) || 'index.html', build)) })
  })
  await context.grantPermissions(['midi', 'midi-sysex'], { origin })
  const page = await context.newPage()
  await page.addInitScript(() => {
    const request = navigator.requestMIDIAccess.bind(navigator)
    const send = MIDIOutput.prototype.send
    let access, sent = 0, requested = false, blocked = false
    navigator.requestMIDIAccess = async options => {
      if (requested || options?.sysex !== true) {
        blocked = true
        throw Error('Unexpected MIDI access')
      }
      requested = true
      access = await request(options)
      return access
    }
    MIDIOutput.prototype.send = function (bytes, time) {
      const data = Array.from(bytes)
      const identity = [240,126,127,6,1,247]
      const greet = [240,0,32,118,51,64,data[6],data[7],1,247]
      const expected = sent === 0 ? identity : greet
      const matches = data.length === expected.length && data.every((b, i) => b === expected[i])
      const idValid = Number.isInteger(data[6]) && data[6] >= 96 && data[6] <= 127 &&
        Number.isInteger(data[7]) && data[7] >= 0 && data[7] <= 127 && (data[6] > 96 || data[7] > 0)
      if (!access?.sysexEnabled || access.outputs.get(this.id) !== this || this.name !== 'EP-133' ||
          this.manufacturer !== 'teenage engineering' || this.connection !== 'open' || time !== undefined ||
          blocked || sent >= 2 || !matches || (sent === 1 && !idValid)) {
        blocked = true
        throw Error('Blocked MIDI output')
      }
      sent++
      send.call(this, data)
    }
    window.inquiryPassed = () => !!access && !blocked && sent === 2 && !access.onstatechange &&
      [...access.inputs.values(), ...access.outputs.values()].filter(port => port.name === 'EP-133')
        .every(port => port.connection === 'closed' && !port.onmidimessage)
  })
  await page.goto(origin)
  await page.getByRole('button', { name: 'Device', exact: true }).click()
  await page.getByRole('checkbox', { name: /Sampler stopped/ }).check()
  await page.getByRole('button', { name: 'Check firmware' }).click()
  await page.getByRole('button', { name: 'Check firmware' }).waitFor({ timeout: 45000 })
  const result = page.locator('.firmware-screen')
  if (!await result.locator('b').count() || !await page.evaluate(() => window.inquiryPassed())) {
    console.error(await result.locator('strong').textContent({ timeout: 1000 }).catch(() => 'Check port cleanup.'))
    throw Error('Hardware verification did not complete.')
  }
  console.log(await result.innerText())
  console.log('Two read-only inquiries sent. Both ports closed.')
} finally {
  await browser.close()
}
