import { expect, test, type Page } from '@playwright/test'
import { readWave, writeWave } from '../src/samples/wave.ts'

const button = (page:Page,name:string)=>page.getByRole('button',{name,exact:true})
async function field(page:Page,label:string,value:number) {
  const input = page.getByRole('spinbutton',{name:label,exact:true})
  await input.fill(String(value))
  await input.press('Enter')
}

async function upload(page:Page,file:ArrayBuffer) {
  await page.getByLabel('Import sample file').setInputFiles({
    name:'Return.wav',mimeType:'audio/wav',buffer:Buffer.from(file),
  })
}

test.beforeEach(async ({page})=>{
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'requestMIDIAccess',{value:undefined})
    Object.defineProperty(navigator,'mediaDevices',{value:Object.assign(new EventTarget(),{
      enumerateDevices:async()=>[],
    })})
    // Use real Web Audio scheduling and buffers. Isolate the final bus.
    Object.defineProperty(BaseAudioContext.prototype,'destination',{get() {
      return this.silentBus ??= this.createGain()
    }})
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      document.body.dataset.voice = [this.buffer?.sampleRate,this.buffer?.numberOfChannels,this.buffer?.length,this.loop].join('/')
      return start.apply(this,args)
    }
    const close = AudioContext.prototype.close
    AudioContext.prototype.close = function () {
      document.body.dataset.audioClosed = 'yes'
      return close.call(this)
    }
  })
  await page.goto('/')
  await button(page,'Samples').click()
  await expect(page.getByLabel('Sample name')).toHaveValue('House kick')
})

test('import, edit, audition, save, reload and export real WAV channels at source rate',async({page})=>{
  const l = new Float32Array(4410).fill(.25), r = new Float32Array(4410).fill(-.5)
  await upload(page,writeWave({rate:44100,channels:[l,r]}))
  await expect(page.getByText('Stereo · 44100 Hz')).toBeVisible()
  await field(page,'Trim in',441)
  await field(page,'Trim out',3969)
  await field(page,'Fade in',10)
  await field(page,'Fade out',20)
  await field(page,'Gain',9)
  await expect(button(page,'Export WAV')).toBeDisabled()
  await expect(button(page,'Audition sample')).toBeDisabled()
  await button(page,'Normalise −1 dBFS').click()
  await expect(page.getByText('Peak -1.00 dBFS')).toBeVisible()
  await button(page,'Loop').click()
  await button(page,'Audition sample').click()
  await expect(page.locator('body')).toHaveAttribute('data-voice','44100/2/3528/true')
  await page.keyboard.press('Escape')
  await expect(button(page,'Stop audition')).toHaveCount(0)
  await button(page,'Bypass FX').click()
  await expect(page.getByText('Peak -6.02 dBFS')).toBeVisible()
  await button(page,'Save copy').click()
  await expect(button(page,'Return')).toBeVisible()
  await button(page,'Save copy').click()
  await expect(page.getByRole('alert')).toContainText('Name already saved')
  await page.reload()
  await button(page,'Samples').click()
  await button(page,'Return').click()
  await expect(page.getByLabel('Trim in')).toHaveValue('441')
  await expect(page.getByText('Peak -1.00 dBFS')).toBeVisible()
  const download = page.waitForEvent('download')
  await button(page,'Export WAV').click()
  const wav = await download
  expect(wav.suggestedFilename()).toBe('Return-edit.wav')
  const chunks:Buffer[]=[]
  for await(const chunk of await wav.createReadStream()) chunks.push(chunk)
  const result = readWave(Uint8Array.from(Buffer.concat(chunks)).buffer)
  expect(result.rate).toBe(44100)
  expect(result.channels[0].length).toBe(3528)
  expect(result.channels[1][0]).toBe(0)
  expect(result.channels[1][3527]).toBe(0)
  expect(result.channels[0][441]).toBeCloseTo(.445625,4)
  expect(result.channels[1][441]).toBeCloseTo(-.89125,4)
  await button(page,'Reset edit').click()
  await expect(page.getByLabel('Trim out')).toHaveValue('4410')
  page.once('dialog',d=>d.accept())
  await button(page,'Delete copy Return').click()
  await expect(button(page,'Return')).toHaveCount(0)
})

test('pointer trim, zoom, keyboard history and workspace isolation retain the draft',async({page})=>{
  const canvas = page.locator('.wave-trace canvas')
  const {x,y,width} = (await canvas.boundingBox())!
  await page.mouse.move(x+width*.25,y+35)
  await page.mouse.down()
  await page.mouse.move(x+width*.75,y+35,{steps:7})
  await page.mouse.up()
  const before = Number(await page.getByLabel('Trim in').inputValue())
  expect(before).toBeGreaterThan(5900)
  expect(before).toBeLessThan(6100)
  await button(page,'Zoom to trim').click()
  await expect(button(page,'Show all')).toBeEnabled()
  await page.keyboard.press('Control+z')
  await expect(page.getByLabel('Trim in')).toHaveValue('0')
  await page.keyboard.press('Control+Shift+z')
  await expect(page.getByLabel('Trim in')).toHaveValue(String(before))
  await button(page,'Loop').click()
  await button(page,'Audition sample').click()
  await expect(page.locator('body')).toHaveAttribute('data-voice',/true$/)
  await button(page,'Sequencer').click()
  await expect(page.locator('body')).toHaveAttribute('data-audio-closed','yes')
  await expect(button(page,'Play')).toBeVisible()
  await button(page,'Samples').click()
  await expect(button(page,'Audition sample')).toBeVisible()
  await expect(page.getByLabel('Trim in')).toHaveValue(String(before))
  await page.setViewportSize({width:320,height:740})
  expect(await page.evaluate(()=>document.body.scrollWidth)).toBeLessThanOrEqual(320)
})

test('stereo onset markers handle signed offsets, frame zero, silence and independent rates',async({page})=>{
  await page.getByText('Delay test').click()
  await button(page,'Find onsets').click()
  await expect(page.getByText('720 frames · 15.000 ms')).toBeVisible()
  await field(page,'R return',4560)
  await expect(page.getByText('-240 frames · -5.000 ms')).toBeVisible()
  const a = new Float32Array(2205), b = new Float32Array(2205)
  a[0]=.5
  await upload(page,writeWave({rate:22050,channels:[a,b]}))
  await expect(page.getByText('Stereo · 22050 Hz')).toBeVisible()
  await button(page,'Measure Δ').click()
  await button(page,'Find onsets').click()
  await expect(page.getByText('Set both markers')).toBeVisible()
  await expect(page.getByRole('alert')).toContainText('No crossing')
  await button(page,'Clear markers').click()
  await field(page,'L reference',0)
  await field(page,'R return',441)
  await expect(page.getByText('441 frames · 20.000 ms')).toBeVisible()
})

test('bad input, a cancelled swap and corrupt storage leave the current waveform intact',async({page})=>{
  await field(page,'Trim in',321)
  await upload(page,new ArrayBuffer(44))
  await expect(page.getByRole('alert')).toContainText('RIFF WAV')
  page.once('dialog',d=>d.dismiss())
  await page.getByRole('button',{name:/Handclap/}).click()
  await expect(page.getByLabel('Trim in')).toHaveValue('321')
  await button(page,'Save copy').click()
  await expect(page.getByText('Saved copies · 1')).toBeVisible()
  await page.evaluate(()=>new Promise<void>((resolve,reject)=>{
    const db = indexedDB.open('ko-studio-samples',1)
    db.onsuccess=()=>{
      const tx = db.result.transaction('clips','readwrite')
      tx.objectStore('clips').put({version:10},'House kick')
      tx.oncomplete=()=>{db.result.close();resolve()}
      tx.onabort=()=>reject(tx.error)
    }
  }))
  await button(page,'House kick').click()
  await expect(page.getByRole('alert')).toContainText('incompatible sample')
  await expect(page.getByLabel('Trim in')).toHaveValue('321')
})

test('maximum-duration stereo at 96 kHz keeps its last frame and guards a hidden draft',async({page})=>{
  const frames = 96000*15
  const l = new Float32Array(frames), r = new Float32Array(frames)
  r[frames-1] = .5
  await upload(page,writeWave({rate:96000,channels:[l,r]}))
  await expect(page.getByLabel('Trim out')).toHaveValue('1440000')
  await field(page,'Trim in',frames-1)
  await expect(page.getByText('Peak -6.02 dBFS')).toBeVisible()
  await button(page,'Zoom to trim').click()
  await button(page,'Sequencer').click()
  expect(await page.evaluate(()=>window.dispatchEvent(new Event('beforeunload',{cancelable:true})))).toBe(false)
  await button(page,'Samples').click()
  await button(page,'Undo').click()
  expect(await page.evaluate(()=>window.dispatchEvent(new Event('beforeunload',{cancelable:true})))).toBe(true)
})
