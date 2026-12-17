import { expect, test, type Page } from '@playwright/test'
import { build } from 'vite'
import { resolve } from 'node:path'
import { inventoryFixture } from '../tests/inventory-fixture.ts'
import { metadata, identity, greeting } from '../tests/identity-fixture.ts'
import type { Inquiry } from '../src/device/file-wire.ts'

// Separate, memory-only build. The production entry never imports the lab.
const files = new Map<string, string | Buffer>()
test.beforeAll(async () => {
  const output = await build({
    logLevel:'error',
    build:{write:false, rolldownOptions:{input:resolve('tests/inventory.html')}},
  })
  for (const bundle of [output].flat()) {
    if (!('output' in bundle)) throw Error('Expected a static test build')
    for (const chunk of bundle.output)
      files.set('/'+chunk.fileName, chunk.type==='chunk' ? chunk.code : Buffer.from(chunk.source))
  }
})

// Decode the actual outbound bytes independently, rejecting anything outside
// the read allowlist before handing a typed request to the fake device.
function request(frame: number[]): Inquiry {
  const b = frame.slice(9, -1).flatMap((v, i, a) => i % 8 ?
    [v + ((a[i - i % 8] >> (i % 8 - 1)) & 1) * 128] : [])
  const word = (i: number) => b[i] * 256 + b[i+1]
  if (b.join() === '1,0,0,64,0,0') return { kind:'init' }
  if (b.length===5 && b[0]===4) return {kind:'list',page:word(1),node:word(3)}
  if (b.length===6 && word(0)===0x0702) return {kind:'metadata',node:word(2),page:word(4)}
  if (b.length===8 && word(0)===0x0300 && b.slice(4).every(n=>n===0)) return {kind:'open',node:word(2)}
  if (b.length===4 && word(0)===0x0301) return {kind:'page',page:word(2)}
  throw Error('Unexpected command')
}

async function simulate(page: Page, mode: 'ok'|'cancel'|'stale'|'unsupported' = 'ok') {
  const { response } = inventoryFixture()
  const queries: Inquiry[] = []
  const sent: number[][] = []
  await page.exposeFunction('deviceReply', (packet: number[]) => {
    sent.push(packet)
    if (sent.length === 1) {
      expect(packet).toEqual([240,126,127,6,1,247])
      return identity
    }
    const id = (packet[6]-96)*128 + packet[7]
    if (sent.length === 2) {
      expect(packet[8]).toBe(1)
      return [...greeting(mode === 'unsupported' ? metadata : metadata.replaceAll('3.7.9','2.6.1'),id)]
    }
    const previous = sent.at(-2)!
    expect(id).toBe((previous[6]*128 + previous[7] - 96*128) % 4095 + 1)
    expect(packet.slice(0,6)).toEqual([240,0,32,118,51,64])
    expect(packet[8]).toBe(5)
    expect(packet.at(-1)).toBe(247)
    const q = request(packet)
    queries.push(q)
    if (mode === 'cancel' && q.kind === 'page') return null
    const data = response(q)
    const result = [240,0,32,118,51,64,packet[6]-64,packet[7],5,0]
    if (mode === 'stale' && q.kind==='page') result[7] ^= 1
    for (let i=0; i<data.length; i+=7) {
      const part=data.slice(i,i+7)
      result.push(part.reduce((m,x,j)=>m+Math.floor(x/128)*2**j,0),...part.map(x=>x%128))
    }
    return result.concat(247)
  })
  await page.addInitScript(() => {
    Object.defineProperty(navigator,'requestMIDIAccess',{value:async ()=>{
      document.body.dataset.midiRequested='yes'
      throw Error('A simulation must never request MIDI')
    }})
  })
  await page.route('**/*', route=>{
    const path = new URL(route.request().url()).pathname
    const body = files.get(path)
    if (!body) return route.abort()
    const contentType = path.endsWith('.html') ? 'text/html' : path.endsWith('.css') ? 'text/css' : 'text/javascript'
    return route.fulfill({body,contentType})
  })
  await page.goto('/tests/inventory.html')
  const read = page.getByRole('button',{name:'Simulate inventory'})
  expect(sent).toHaveLength(0)
  await read.click()
  return {queries,sent}
}

test.afterEach(async ({page})=>{
  await expect(page.locator('body')).not.toHaveAttribute('data-midi-requested','yes')
})

test('production bundles contain no inventory transport, reader or simulator', async () => {
  const output = await build({logLevel:'error', build:{write:false}})
  const modules = [output].flat().flatMap(bundle => {
    if (!('output' in bundle)) throw Error('Expected a production build')
    return bundle.output.flatMap(chunk => chunk.type === 'chunk' ? Object.keys(chunk.modules) : [])
  }).map(id => id.replaceAll('\\', '/'))
  expect(modules.some(id => id.endsWith('/src/device/discovery.ts'))).toBe(true)
  expect(modules.filter(id => /\/(device\/(file-wire|inventory)|ui\/Inventory|tests\/(inventory-lab|replay))\.tsx?$/.test(id))).toEqual([])
})

test('separate inventory reads projects and pad metadata, then all browsing stays local', async ({page})=>{
  const {queries,sent} = await simulate(page)
  const view=page.getByRole('region',{name:'Sampler inventory'})
  await expect(view).toBeVisible()
  expect(queries[0]).toEqual({kind:'init'})
  expect(queries.filter(q=>q.kind==='open')).toEqual([{kind:'open',node:3000},{kind:'open',node:8000}])
  const messages = sent.length
  await expect(view).toContainText('29.00 MB free')
  await expect(view).toContainText('P01 active at capture')
  await expect(view).toContainText('A22 (88 bytes)')
  await expect(page.locator('body')).not.toContainText('HIDDEN_SENTINEL')
  await view.getByRole('button',{name:/A7.*Synthetic Kick/}).click()
  await expect(view).toContainText('Live slot 017 · Project slot 017')
  await expect(view).toContainText('46,875 Hz · Mono · s16')
  await view.getByRole('button',{name:/P06.*0\/48/}).click()
  await expect(view).toContainText('Directory entries only')
  await view.getByRole('button',{name:'P01 · A7'}).click()
  await expect(view).toContainText('126 BPM')
  await page.getByLabel('Search sampler sounds').fill('257')
  await page.getByLabel('Sampler sounds',{exact:true}).selectOption('257')
  await expect(view).toContainText('44,100 Hz · Stereo')
  for (const width of [320,390,860,1420]) {
    await page.setViewportSize({width,height:900})
    expect(await view.evaluate(node=>node.scrollWidth<=node.clientWidth)).toBe(true)
  }
  await page.getByRole('button',{name:'Clear snapshot'}).click()
  await expect(view).toHaveCount(0)
  expect(sent).toHaveLength(messages)
})

for (const mode of ['stale','cancel','unsupported'] as const) {
  test('no partial results or retry after ' + mode, async ({page})=>{
    const {queries} = await simulate(page,mode)
    if(mode==='cancel') {
      await expect.poll(()=>queries.at(-1)?.kind).toBe('page')
      await page.getByRole('button',{name:'Cancel check'}).click()
    }
    await expect(page.getByRole('status')).toContainText(
      mode==='cancel'?'cancelled':mode==='stale'?'Unexpected or declined':'requires EP-133 OS')
    await expect(page.locator('.inventory')).toHaveCount(0)
    if(mode==='unsupported') expect(queries).toHaveLength(0)
    else expect(queries.filter(q=>q.kind==='page')).toHaveLength(1)
  })
}
