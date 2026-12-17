import { test,expect,type Page } from '@playwright/test'
import { unpack } from '../src/sequencer/bundle.ts'
import { readWave } from '../src/samples/wave.ts'
import { archiveFixture } from '../tests/archive-fixture.ts'

test('backup inspector identifies a newer pattern without offering it for conversion',async({page})=>{
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'requestMIDIAccess',{value:()=>{
      document.body.dataset.requested='yes'
      throw Error('No hardware')
    }})
  })
  await page.goto('/')
  await page.getByRole('button',{name:'Device',exact:true}).click()
  await page.getByLabel('EP backup file').setInputFiles({
    name:'synthetic.ppak',mimeType:'application/octet-stream',buffer:archiveFixture('opaque','recent'),
  })
  await page.getByRole('button',{name:'P01'}).click()
  await expect(page.getByText(/Patterns present with undecoded notes/)).toContainText('A22')
  await expect(page.getByLabel('Backup pattern').locator('option')).toHaveCount(1)
  await expect(page.getByLabel('Backup pattern')).not.toContainText('A22')
  await expect(page.locator('body')).not.toHaveAttribute('data-requested','yes')
})

test('Device reads a synthetic backup without Web MIDI, project edits or persistent audio',async({page})=>{
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'requestMIDIAccess',{value:()=>{
      document.body.dataset.requested='yes'
      throw Error('No hardware')
    }})
  })
  await page.goto('/')
  await page.getByRole('button',{name:'Device',exact:true}).click()
  await page.getByLabel('EP backup file').setInputFiles({
    name:'fixture.ppak',mimeType:'application/octet-stream',buffer:archiveFixture(),
  })
  await expect(page.getByText(/captured OS 2.5.1/)).toBeVisible()
  await page.getByRole('button',{name:'P01'}).click()
  await page.getByText('Pad assignments and scenes').click()
  await expect(page.getByText('A7 · 17 Generated')).toBeVisible()
  await expect(page.getByText(/projection adds 10, removes 1/)).toBeVisible()
  await page.getByText('Note changes · projected only').click()
  await expect(page.getByText(/− A7 · tick 0/)).toBeVisible()
  await expect(page.getByText(/Reverse check for a straight Studio grid/)).toContainText('Gate length')
  await page.getByLabel('Inspect backup sound').selectOption('17')
  await expect(page.getByText(/17 · Generated · 48000 Hz/)).toBeVisible()
  await page.getByRole('button',{name:'Close backup'}).click()
  await expect(page.getByText(/captured OS/)).toHaveCount(0)
  expect(await page.evaluate(()=>document.body.dataset.requested)).toBeUndefined()
  await expect(page.getByLabel('Pattern name',{exact:true})).toHaveValue('Classic house')
  expect(await page.evaluate(async()=>(await indexedDB.databases()).map(db=>db.name))).not.toContain('ko-studio-instruments')
})

async function offline(page:Page) {
  page.setDefaultTimeout(4500)
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'requestMIDIAccess',{value:()=>{
      document.body.dataset.requested='yes'
      throw Error('MIDI disabled')
    }})
    Object.defineProperty(navigator,'mediaDevices',{value:Object.assign(new EventTarget(),{enumerateDevices:async()=>[]})})
    Object.defineProperty(AudioContext.prototype,'destination',{get(){return this.bus??=this.createGain()}})
    const start=AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start=function(...args) {
      if(this.context instanceof AudioContext) document.body.dataset.attacks=String(Number(document.body.dataset.attacks??0)+1)
      document.body.dataset.played=[this.buffer?.sampleRate,this.buffer?.numberOfChannels].join('/')
      return start.apply(this,args)
    }
  })
  await page.goto('/')
  const button=(name:string)=>page.getByRole('button',{name,exact:true})
  const press=(name:string)=>button(name).click()
  await press('Device')
  return {press,button}
}

test('search, audition, sample save and kit save do not change the working music or open MIDI',async({page})=>{
  const {press}=await offline(page)
  await page.getByLabel('EP backup file').setInputFiles({
    name:'project.pak',mimeType:'application/octet-stream',buffer:archiveFixture(),
  })
  await press('P01')
  await expect(page.getByText(/Unavailable · Automation/)).toBeVisible()
  await page.getByLabel('Search backup sounds').fill('not present')
  await expect(page.getByLabel('Inspect backup sound')).toContainText('No matching WAVs')
  await page.getByLabel('Search backup sounds').fill('GEN')
  await page.locator('.archive-keys button').first().click()
  await expect(page.locator('body')).toHaveAttribute('data-played','48000/1')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button',{name:'Audition WAV'})).toBeVisible()
  await page.getByLabel('Local sample name').fill('Imported clap')
  await press('Save to Samples')
  await expect(page.locator('.archive-result')).toContainText('Imported clap')
  await press('Save to Samples')
  await expect(page.locator('.archive-result')).toContainText('Name already used')
  await page.getByLabel('Local kit name').fill('My archive kit')
  await press('Save local kit')
  await expect(page.locator('.archive-result')).toContainText('1 local pad.')
  await press('Save local kit')
  await expect(page.locator('.archive-result')).toContainText('Name already used')
  await expect(page.getByLabel('Pattern name',{exact:true})).toHaveValue('Classic house')
  await press('Close backup')
  await press('Samples')
  await press('Imported clap')
  await expect(page.getByLabel('Sample name')).toHaveValue('Imported clap')
  await press('Library')
  await expect(page.getByText('My archive kit',{exact:true})).toBeVisible()
  await press('Load kit')
  await expect(page.locator('[data-track-note="45"]')).toContainText('017 Generated')
  expect(await page.evaluate(()=>document.body.dataset.requested)).toBeUndefined()
})

test('native group requires gate review and opens a local-only project with undo, reload and audio',async({page})=>{
  const {press,button}=await offline(page)
  await page.getByLabel('EP backup file').setInputFiles({
    name:'pattern.ppak',mimeType:'application/octet-stream',buffer:archiveFixture('opaque','notes'),
  })
  await press('P01')
  await expect(button('Open pattern in Studio')).toBeDisabled()
  await expect(page.getByText(/20 ticks → 83%/)).toBeVisible()
  await page.getByLabel('Accept rounded or shortened gates').check()
  await page.getByLabel('Local pattern name').fill('Reverse test')
  await press('Open pattern in Studio')
  await expect(page.getByLabel('Pattern name',{exact:true})).toHaveValue('Reverse test')
  await expect(page.locator('.source-badge')).toHaveCount(1)
  await expect(page.getByLabel('Track source')).toHaveValue('sample')
  await expect(button('017 Generated step 3')).toHaveAttribute('aria-pressed','true')
  await press('Undo')
  await expect(page.getByLabel('Pattern name',{exact:true})).toHaveValue('Classic house')
  await press('Redo')
  await expect(page.getByText('Autosaved',{exact:true})).toBeVisible()
  await page.reload()
  await expect(page.getByLabel('Pattern name',{exact:true})).toHaveValue('Reverse test')
  await press('Play')
  await expect(page.locator('body')).toHaveAttribute('data-played','48000/1')
  await press('Stop')
  expect(await page.evaluate(()=>document.body.dataset.requested)).toBeUndefined()
})

// Optional evidence run. Never check in factory audio or an archive.
if(process.env.KO_FACTORY_ARCHIVE) test('official factory archive · local pad map, kit, new beat and playback',async({page})=>{
  const {press,button}=await offline(page)
  await page.getByLabel('EP backup file').setInputFiles(process.env.KO_FACTORY_ARCHIVE!)
  await expect(page.getByText(/309 WAV entries/)).toBeVisible()
  for(const n of [6,7,8,9]) {
    await press('P0'+n)
    await expect(page.getByText(new RegExp('folders only for P0'+n))).toBeVisible()
    await expect(button('Save local kit')).toHaveCount(0)
  }
  for(const n of [5,4,3,2,1]){
    await press('P0'+n)
    await expect(page.locator('.archive-copy')).toContainText('36 pads')
    await expect(page.locator('.archive-keys button:enabled')).toHaveCount(12)
  }
  await press('Backup group D')
  await expect(page.locator('.archive-keys button:enabled')).toHaveCount(0)
  await press('Backup group A')
  await page.locator('.archive-keys button').nth(9).click()
  await expect(page.locator('body')).toHaveAttribute('data-played',/^46875\/[12]$/)
  await expect(page.locator('.archive-screen')).toContainText('1 · micro kick')
  await press('Save local kit')
  await expect(page.locator('.archive-result')).toContainText('36 local pads')
  await page.getByLabel('Copy pad range').selectOption('A')
  await expect(page.locator('.archive-copy')).toContainText('12 pads')
  await press('Open blank grid')
  await expect(page.locator('.source-badge svg')).toHaveCount(12)
  await expect(page.locator('.step[aria-pressed=true]')).toHaveCount(0)
  await press('001 micro kick step 1')
  await press('Play')
  await expect(button('Stop playback')).toBeVisible()
  await press('Stop')
  await expect(page.getByText('Autosaved',{exact:true})).toBeVisible()
  await page.reload()
  await expect(button('001 micro kick step 1')).toHaveAttribute('aria-pressed','true')
  await press('Play')
  await expect(page.locator('body')).toHaveAttribute('data-played',/^46875\/[12]$/)
  await press('Stop')
  await press('Library')
  await press('Load kit')
  await expect(page.locator('.source-badge svg')).toHaveCount(36)
  await expect(button('001 micro kick step 1')).toHaveAttribute('aria-pressed','true')
  expect(await page.evaluate(()=>document.body.dataset.requested)).toBeUndefined()
})

if(process.env.KO_FACTORY_ARCHIVE) test('house starter uses verified factory addresses, with an audible offline render and no port access',async({page})=>{
  const {press,button}=await offline(page)
  await page.getByLabel('EP backup file').setInputFiles(process.env.KO_FACTORY_ARCHIVE!)
  await press('P02')
  await expect(page.locator('.archive-keys button:enabled')).toHaveCount(12)
  await expect(button('Open house loop')).toHaveCount(0)
  await press('P01')
  await press('Open house loop')
  await expect(page.locator('.source-badge svg')).toHaveCount(12)
  await expect(page.locator('[data-track-note="36"]')).toContainText('001 micro kick')
  await expect(page.locator('[data-track-note="38"]')).toContainText('300 nt clap')
  await expect(page.locator('.step[aria-pressed=true]')).toHaveCount(22)
  await expect(button('Kick step 1')).toHaveAttribute('aria-pressed','true')
  await press('Play')
  await expect.poll(()=>page.evaluate(()=>Number(document.body.dataset.attacks??0))).toBeGreaterThanOrEqual(22)
  await press('Stop')
  await press('Render')
  const [file]=await Promise.all([page.waitForEvent('download',{timeout:6000}),press('Render stereo WAV')])
  const chunks:Buffer[]=[]
  for await(const chunk of await file.createReadStream()) chunks.push(chunk)
  const wav=readWave(Uint8Array.from(Buffer.concat(chunks)).buffer)
  expect(wav.channels).toHaveLength(2)
  expect(wav.channels[0].length).toEqual(91429)
  expect(wav.channels[0].some(x=>Math.abs(x)>.05)).toBeTruthy()
  await file.delete()
  await press('Undo')
  await expect(page.getByLabel('Pattern name',{exact:true})).toHaveValue('Classic house')
  expect(await page.evaluate(()=>document.body.dataset.requested)).toBeUndefined()
})

test('index limits results to known assignments and exposes opaque raw bytes without MIDI',async({page})=>{
  const {press}=await offline(page)
  await page.getByLabel('EP backup file').setInputFiles({
    name:'shape.ppak',mimeType:'application/octet-stream',buffer:archiveFixture('opaque','recent'),
  })
  await press('P01')
  await press('Index formats & pads')
  await page.getByLabel('Archive format').selectOption('Mono · PCM16 · 48000 Hz')
  await page.getByLabel('Archive assignment').selectOption('unused')
  await expect(page.getByLabel('Inspect backup sound')).toContainText('No matching WAVs')
  await page.getByLabel('Archive assignment').selectOption('here')
  await page.getByLabel('Inspect backup sound').selectOption('17')
  await expect(page.locator('.archive-uses')).toContainText('P01 A7')
  await page.getByText(/Original project bytes/).click()
  await page.getByLabel('Project member').selectOption('patterns/a22')
  await expect(page.locator('.native-members')).toContainText('7 bytes per possible record')
  await expect(page.locator('.native-members pre')).toContainText('01 01 0c 00')
  for(const width of [320,390,900,1440]) {
    await page.setViewportSize({width,height:900})
    expect(await page.locator('.backup').evaluate(node=>node.scrollWidth<=node.clientWidth)).toBe(true)
  }
  await expect(page.locator('body')).not.toHaveAttribute('data-requested','yes')
})

if(process.env.KO_NATIVE_ARCHIVE) test('captured A01 opens and exports as an editable audible two-bar Studio project',async({page})=>{
  const {press}=await offline(page)
  await page.getByLabel('EP backup file').setInputFiles(process.env.KO_NATIVE_ARCHIVE!)
  await press('P01')
  await page.getByLabel('Backup pattern').selectOption({label:'A1 · 2 bars'})
  await page.getByLabel('Keep original note durations').check()
  await page.getByLabel('Local pattern name').fill('Reference A01')
  await press('Open pattern in Studio')
  await expect(page.locator('[data-track-note="36"]')).toContainText('700 os_001')
  for(const bar of [1,2]) {
    await press('Bar '+bar)
    await expect(page.locator('.step[aria-pressed=true]')).toHaveCount(2)
    for(const step of [1,9]) await expect(page.getByRole('button',{name:'700 os_001 step '+(step+16*(bar-1)),exact:true})).toHaveAttribute('aria-pressed','true')
  }
  await press('Library')
  const [project]=await Promise.all([page.waitForEvent('download'),press('Export project')])
  const bytes:Buffer[]=[]
  for await(const part of await project.createReadStream()) bytes.push(part)
  const bundle=Buffer.concat(bytes)
  const {content}=await unpack(new Blob([bundle]))
  if(content.kind!=='project') throw Error('Expected a project')
  expect(content.value.pattern.tracks[0].steps.flatMap(h=>h?[h.ticks]:[])).toEqual([24,29,32,29])
  if(process.env.KO_SAVE_REFERENCE) await project.saveAs('private/reference-a01.kostudio')
  await press('Library')
  await press('Render')
  const [wav]=await Promise.all([page.waitForEvent('download'),press('Render stereo WAV')])
  const samples:Buffer[]=[]
  for await(const part of await wav.createReadStream()) samples.push(part)
  const output=readWave(Uint8Array.from(Buffer.concat(samples)).buffer)
  expect(output.channels[0].length).toBe(192000)
  // At 120 BPM and 48 kHz each 96 PPQN tick lasts 250 frames.
  for(const [i,ticks] of [24,29,32,29].entries()) {
    const block=output.channels.map(c=>c.subarray(i*48000,(i+1)*48000))
    expect(block.some(c=>c.subarray(0,128).some(v=>Math.abs(v)>.001))).toBeTruthy()
    const end=Math.max(...block.map(c=>c.findLastIndex(v=>v!==0)+1))
    expect(Math.abs(end-ticks*250)).toBeLessThan(8)
  }
  if(process.env.KO_SAVE_REFERENCE) await wav.saveAs('private/reference-a01.wav')
  await expect(page.locator('body')).not.toHaveAttribute('data-requested','yes')
})
