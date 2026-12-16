// Optional, real-device check. Run only with a trusted local KO Studio dev server.
import { chromium } from '@playwright/test'
import { isEP133 } from '../src/midi/profile.ts'

const origin = 'http://127.0.0.1:5173'
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const context = await browser.newContext()
  // Chrome gates requestMIDIAccess behind its combined MIDI site permission.
  // Scope that grant to this temporary context and enforce a read-only test.
  await context.grantPermissions(['midi', 'midi-sysex'], { origin })
  const page = await context.newPage()
  page.on('pageerror', error => console.error(error))
  await page.addInitScript(() => {
    const request = navigator.requestMIDIAccess.bind(navigator)
    navigator.requestMIDIAccess = async options => {
      if (options?.sysex !== false) throw new Error('Expected ordinary MIDI only')
      const access = await request(options)
      if (access.sysexEnabled) throw new Error('Unexpected SysEx access')
      return access
    }
    MIDIOutput.prototype.send = () => { throw new Error('No sends during port check') }
  })
  await page.goto(origin)
  await page.getByRole('button', { name: 'Connect MIDI' }).click()
  const status = page.getByRole('status')
  try {
    await status.getByText('Connected', { exact: true }).waitFor({ timeout: 6000 })
  } catch {
    console.error(await page.locator('[role=alert]').allTextContents())
    throw new Error('Expected both ports to open. Status: ' + await status.textContent())
  }
  for (const label of ['MIDI input', 'MIDI output']) {
    const name = await page.getByLabel(label, { exact: false }).locator('option:checked').textContent()
    if (!isEP133(name)) throw new Error('No unique EP-133 on ' + label)
    console.log(label, name)
  }
  if (process.argv.includes('--listen')) {
    console.log('Waiting up to five minutes for one EP-133 note on and release.')
    const note = page.locator('.row').filter({ hasText: 'Note on' }).first()
    await note.waitFor({ timeout: 300000 })
    console.log('Input:', await note.innerText())
    const off = page.locator('.row').filter({ hasText: 'Note off' }).first()
    await off.waitFor({ timeout: 15000 })
    console.log('Release:', await off.innerText())
  }
  for (let i = 0; i < 2; i++) {
    await page.getByRole('button', { name: 'Disconnect' }).click()
    await status.getByText('Disconnected', { exact: true }).waitFor()
    if (!i) {
      await page.getByRole('button', { name: 'Connect MIDI' }).click()
      await status.getByText('Connected', { exact: true }).waitFor({ timeout: 6000 })
    }
  }
  console.log('Port discovery, disconnect and manual reconnect passed. No MIDI sent by KO Studio.')
} finally {
  await browser.close()
}
