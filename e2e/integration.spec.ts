import { test,expect,type Page } from '@playwright/test'
import { directory } from '../src/device/archive.ts'
import { readWave,writeWave } from '../src/samples/wave.ts'
import { example } from '../src/samples/examples.ts'

const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true})
const press=(page:Page,name:string)=>button(page,name).click()
const field=async(page:Page,name:string,value:string)=>{
  const input=page.getByLabel(name,{exact:true})
  await input.fill(value)
  await input.press('Enter')
}

async function isolated(page:Page) {
  page.setDefaultTimeout(5000)
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'mediaDevices',{value:Object.assign(new EventTarget(),{enumerateDevices:async()=>[]})})
    Object.defineProperty(AudioContext.prototype,'destination',{get(){return this.bus??=this.createGain()}})
    const start=AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start=function(...args) {
      if (this.context instanceof AudioContext) {
        const body=document.body.dataset
        body.hits=String(Number(body.hits??0)+1)
        body.last=String(this.buffer?.length)
        if(Number(body.hits)<=12) body.starts=(body.starts??'')+String(args[0])+','
      }
      return start.apply(this,args)
    }
    const endpoint={name:'EP-133',state:'connected',connection:'open',open:async()=>{},close:async()=>{}}
    const input={...endpoint,id:'in',onmidimessage:null as null|((e:{data:Uint8Array,timeStamp:number})=>void)}
    const out={...endpoint,id:'out',send:(bytes:number[])=>window.device.sent.push(bytes)}
    window.device={requests:[],sent:[],plug(){},receive(bytes){
      input.onmidimessage?.({data:new Uint8Array(bytes),timeStamp:performance.now()})
    }}
    Object.defineProperty(navigator,'requestMIDIAccess',{value:async()=>({
      inputs:new Map([['in',input]]),outputs:new Map([['out',out]]),
    })})
  })
  await page.goto('/')
}

const perc=Float32Array.from({length:9600},(_,i)=>.6*Math.sin(i*.079)*Math.exp(-i/1800))
const sounds=[
  ['Sub pulse',39,example('House kick')],['Dry clap',40,example('Handclap')],
  ['Silver hat',41,example('Open hat')],['Wood block',43,writeWave({rate:48000,channels:[perc]})],
] as const

async function compose(page:Page) {
  await field(page,'Pattern name','Night shift')
  await press(page,'Samples')
  for(const [name,note,bytes] of sounds) {
    await page.getByLabel('Import sample file').setInputFiles({name:name+'.wav',mimeType:'audio/wav',buffer:Buffer.from(bytes)})
    await expect(page.getByLabel('Sample name')).toHaveValue(name)
    if(note===39) await field(page,'Fade out','175')
    await press(page,'Save copy')
    await expect(page.getByText('Saved “'+name+'” in this browser.')).toBeVisible()
    await page.getByLabel('Assign to pad').selectOption(String(note))
    await press(page,'Assign')
    await expect(page.getByText('Assigned '+name+' to',{exact:false})).toBeVisible()
  }
  await press(page,'Back to Studio')
  await expect(button(page,'Mix track 1')).toContainText('Sub pulse')
  await press(page,'Perc step 8')
  await press(page,'Perc step 15')
  await page.getByLabel('Track Pan',{exact:true}).press('End')
  await page.getByLabel('Track Tune',{exact:true}).press('ArrowUp')
  await page.getByLabel('Track Level',{exact:true}).press('ArrowLeft')
  await page.getByLabel('Swing',{exact:true}).press('ArrowRight')
  await press(page,'Mix track 1')
}

async function download(page:Page,name:string) {
  const [file]=await Promise.all([page.waitForEvent('download',{timeout:8000}),press(page,name)])
  return file
}

test('four imported sounds, mix, render, kit, project, reload and portable restore',async({page,browser})=>{
  await isolated(page)
  await compose(page)
  await press(page,'Edit sound')
  await expect(page.getByLabel('Sample name')).toHaveValue('Sub pulse')
  await expect(page.getByLabel('Fade out')).toHaveValue('175')
  await press(page,'Back to Studio')
  await press(page,'Play')
  await expect.poll(()=>page.evaluate(()=>Number(document.body.dataset.hits))).toBeGreaterThanOrEqual(12)
  await press(page,'Stop')
  const count=await page.evaluate(()=>document.body.dataset.hits)
  await page.waitForTimeout(170)
  expect(await page.evaluate(()=>document.body.dataset.hits)).toEqual(count)
  await press(page,'Library')
  await press(page,'Save pattern')
  await expect(page.getByText('Saved “Night shift”')).toBeVisible()
  await field(page,'Kit name','Concrete')
  await press(page,'Save kit')
  await expect(page.getByText('Saved kit “Concrete”')).toBeVisible()
  const project=await download(page,'Export project')
  const kit=await download(page,'Export kit')
  await press(page,'Library')
  await page.reload()
  await expect(button(page,'Mix track 5')).toContainText('Wood block')
  await press(page,'Mix track 5')
  await expect(page.getByLabel('Track Pan',{exact:true})).toHaveValue('100')
  await expect(page.getByLabel('Track Tune',{exact:true})).toHaveValue('1')
  await expect(page.getByLabel('Track Level',{exact:true})).toHaveValue('-7')
  await press(page,'Mix track 1')
  if(process.env.KO_EVIDENCE) {
    await project.saveAs('private/night-shift.kostudio')
    await kit.saveAs('private/concrete.kokit')
    await page.setViewportSize({width:1440,height:1140})
    await page.evaluate(()=>scrollTo(0,0))
    await page.screenshot({path:'private/studio-3b.png'})
  }
  await press(page,'Render')
  const wav=await download(page,'Render stereo WAV')
  if(process.env.KO_EVIDENCE) await wav.saveAs('private/night-shift.wav')
  const chunks:Buffer[]=[]
  for await(const chunk of await wav.createReadStream()) chunks.push(chunk)
  const sound=readWave(Uint8Array.from(Buffer.concat(chunks)).buffer)
  expect(sound.rate).toBe(48000)
  expect(sound.channels).toHaveLength(2)
  expect(sound.channels[0]).toHaveLength(Math.round(48000*240/126))
  expect(sound.channels[0].some(v=>Math.abs(v)>.02)).toBeTruthy()
  expect(sound.channels[1].some((v,i)=>v-sound.channels[0][i]>.01)).toBeTruthy()
  const clean=await browser.newPage()
  try {
    await isolated(clean)
    await press(clean,'Library')
    await clean.getByLabel('Import bundle').setInputFiles(await kit.path())
    await expect(clean.getByText('Saved kit “Concrete”')).toBeVisible()
    await press(clean,'Load kit')
    await expect(button(clean,'Mix track 1')).toContainText('Sub pulse')
    await expect(button(clean,'Perc step 8')).toHaveAttribute('aria-pressed','false')
    await clean.getByLabel('Import bundle').setInputFiles(await project.path())
    await expect(clean.getByText(/Project restored with audio/)).toBeVisible()
    await expect(button(clean,'Perc step 8')).toHaveAttribute('aria-pressed','true')
    await press(clean,'Library')
    await press(clean,'Render')
    const repeat=await download(clean,'Render stereo WAV')
    if(process.env.KO_EVIDENCE) await repeat.saveAs('private/restored.wav')
    const again:Buffer[]=[]
    for await(const chunk of await repeat.createReadStream()) again.push(chunk)
    // Web Audio can sum voices in different orders across fresh contexts.
    // Compare every sample within one 16-bit code, and the entire header exactly.
    const first=Buffer.concat(chunks),restored=Buffer.concat(again)
    expect(restored.length).toBe(first.length)
    expect(restored.subarray(0,44)).toEqual(first.subarray(0,44))
    let maximum=0
    for(let i=44;i<first.length;i+=2) maximum=Math.max(maximum,Math.abs(first.readInt16LE(i)-restored.readInt16LE(i)))
    expect(maximum).toBeLessThanOrEqual(1)
  } finally {await clean.close()}
})

test('controller opt-in, virtual and keyboard playback, MIDI isolation and hybrid export guard',async({page})=>{
  await isolated(page)
  await press(page,'Samples')
  await press(page,'Assign')
  await expect(page.getByText(/Assigned House kick/)).toBeVisible()
  await press(page,'Back to Studio')
  await press(page,'Connect MIDI')
  await expect(page.getByRole('status')).toHaveText('Connected')
  const tap=()=>page.evaluate(()=>{window.device.receive([144,39,120]);window.device.receive([128,39,0])})
  const hits=()=>page.evaluate(()=>Number(document.body.dataset.hits??0))
  await tap()
  expect(await hits()).toBe(0)
  await expect(page.locator('.last-pad')).toContainText('Pad input off')
  await page.locator('[data-note="39"]').click()
  await page.keyboard.press('1')
  await press(page,'Audition track 1')
  await expect.poll(hits).toBe(3)
  await press(page,'Pad input')
  await expect(button(page,'Pad input')).toHaveAttribute('aria-pressed','true')
  await tap()
  await expect.poll(hits).toBe(4)
  await expect(page.locator('.pad[data-hit], .step-row[data-hit]')).toHaveCount(2)
  await expect(page.locator('[data-hit]')).toHaveCount(0)
  await expect(page.locator('.last-pad')).toContainText('A1 · CH 01 · velocity 120 · Kick / House kick · Local trigger')
  await page.evaluate(()=>window.device.receive([145,83,64]))
  await expect(page.locator('.last-pad')).toContainText('D9 · CH 02 · velocity 64 · No track assigned')
  await page.evaluate(()=>{window.device.receive([145,83,0]);window.device.receive([144,24,70]);window.device.receive([144,24,0])})
  await expect(page.locator('.last-pad')).toContainText('MIDI 24 · CH 01 · velocity 70 · Outside the standard pad map')
  expect(await hits()).toBe(4)
  expect(await page.evaluate(()=>window.device.sent)).toHaveLength(0)
  await press(page,'Play')
  await expect.poll(()=>page.evaluate(()=>window.device.sent.length)).toBeGreaterThan(0)
  await press(page,'Stop')
  expect(await page.evaluate(()=>window.device.sent.some(b=>b[1]===39))).toBeFalsy()
  await press(page,'Render')
  await press(page,'Render stereo WAV')
  await expect(page.getByText(/Cannot render MIDI tracks/)).toContainText('Clap')
  await page.getByLabel('Track source').selectOption('midi')
  await press(page,'Audition track 1')
  await expect.poll(()=>page.evaluate(()=>window.device.sent.some(b=>b[0]===144&&b[1]===39))).toBe(true)
  await page.getByLabel('Track source').selectOption('sample')
  await expect(button(page,'Mix track 1')).toContainText('House kick')
  await expect(button(page,'Pad input')).toHaveAttribute('aria-pressed','false')
})

test('kit rename and duplication are independent, missing audio never falls back to a connected sampler',async({page})=>{
  await isolated(page)
  await press(page,'Samples')
  await press(page,'Assign')
  await expect(page.getByText(/Assigned House kick/)).toBeVisible()
  await press(page,'Library')
  await press(page,'Save kit')
  await expect(button(page,'Duplicate kit')).toBeEnabled()
  page.once('dialog',d=>d.accept('Second kit'))
  await press(page,'Duplicate kit')
  await expect(page.getByText('Second kit',{exact:true})).toBeVisible()
  page.once('dialog',d=>d.accept('Third kit'))
  await button(page,'Rename kit').last().click()
  await expect(page.getByText('Third kit',{exact:true})).toBeVisible()
  await expect(page.getByText('My kit',{exact:true})).toBeVisible()
  await page.evaluate(()=>new Promise<void>((resolve,reject)=>{
    const open=indexedDB.open('ko-studio-instruments')
    open.onsuccess=()=>{
      const tx=open.result.transaction('assets','readwrite')
      tx.objectStore('assets').clear()
      tx.oncomplete=()=>{open.result.close();resolve()}
      tx.onabort=()=>reject(tx.error)
    }
  }))
  await page.reload()
  await expect(button(page,'Mix track 1')).toContainText('Missing')
  await press(page,'Connect MIDI')
  await expect(page.getByRole('status')).toHaveText('Connected')
  await press(page,'Play')
  await expect(page.locator('.notice')).toContainText('Missing sound')
  await page.keyboard.press('1')
  expect(await page.evaluate(()=>window.device.sent)).toEqual([])
  await press(page,'Samples')
  await press(page,'Assign')
  await expect(page.getByText(/Assigned House kick/)).toBeVisible()
  await press(page,'Back to Studio')
  await press(page,'Audition track 1')
  await expect(page.locator('body')).toHaveAttribute('data-hits','1')
})

test('linked revision updates only the participating pads and assignments remain undoable',async({page})=>{
  await isolated(page)
  await press(page,'Samples')
  await page.getByLabel('Link revisions').check()
  for(const note of [39,40,41]){
    if(note===41) await page.getByLabel('Link revisions').uncheck()
    await page.getByLabel('Assign to pad').selectOption(String(note))
    await press(page,'Assign')
    await expect(page.getByText('Assigned House kick to A'+(note-38),{exact:false})).toBeVisible()
  }
  await field(page,'Trim out','12000')
  await field(page,'Sample name','Short kick')
  await press(page,'Update linked (2)')
  await expect(page.getByText('Updated 2 linked pads.')).toBeVisible()
  await press(page,'Back to Studio')
  await expect(button(page,'Mix track 2')).toContainText('Short kick')
  await expect(button(page,'Mix track 3')).toContainText('House kick')
  await press(page,'Audition track 1')
  await expect(page.locator('body')).toHaveAttribute('data-last','12000')
  await press(page,'Undo')
  await expect(button(page,'Mix track 2')).toContainText('House kick')
  await press(page,'Redo')
  await expect(button(page,'Mix track 1')).toContainText('Short kick')
})

async function renderLeft(page:Page) {
  const file=await download(page,'Render stereo WAV')
  const chunks:Buffer[]=[]
  for await(const chunk of await file.createReadStream()) chunks.push(chunk)
  return readWave(Uint8Array.from(Buffer.concat(chunks)).buffer).channels[0]
}

test('synthesised bass, filter, drive, live node cleanup and a dry bypass after reload',async({page})=>{
  await page.addInitScript(()=>{
    const original=AudioNode.prototype.disconnect
    AudioNode.prototype.disconnect=function(this:AudioNode) {
      if(this instanceof WaveShaperNode && this.context instanceof AudioContext)
        document.body.dataset.disposed='yes'
      return Reflect.apply(original,this,arguments)
    } as typeof original
    const create=AudioContext.prototype.createWaveShaper
    AudioContext.prototype.createWaveShaper=function() {
      document.body.dataset.drive='yes'
      return create.call(this)
    }
  })
  await isolated(page)
  await press(page,'Samples')
  await page.locator('.synth summary').click()
  await page.getByLabel('Harmonics').press('Home')
  await press(page,'Create sound')
  await expect(page.getByLabel('Sample name')).toHaveValue('Bass A1')
  await press(page,'Assign')
  await expect(page.getByText(/Assigned Bass A1/)).toBeVisible()
  await press(page,'Back to Studio')
  await press(page,'solo track 1')
  await press(page,'Render')
  const peak=(array:Float32Array)=>array.reduce((p,v)=>Math.max(p,Math.abs(v)),0)
  const dry=await renderLeft(page)
  await page.locator('.tone summary').click()
  await page.getByLabel('Track filter').selectOption('highpass')
  const thin=await renderLeft(page)
  expect(peak(thin)).toBeLessThan(peak(dry)*.1)
  await page.getByLabel('Track filter').selectOption('lowpass')
  await page.getByLabel('Track Drive').press('End')
  const loud=await renderLeft(page)
  expect(peak(loud)).toBeGreaterThan(peak(dry)*1.1)
  await press(page,'Play')
  await expect(page.locator('body')).toHaveAttribute('data-drive','yes')
  await press(page,'Stop')
  await expect(page.locator('body')).toHaveAttribute('data-disposed','yes')
  await page.reload()
  await page.locator('.tone summary').click()
  await expect(page.getByLabel('Track Drive')).toHaveValue('24')
  await expect(page.getByLabel('Track filter')).toHaveValue('lowpass')
  await press(page,'Bypass')
  await press(page,'Render')
  expect(Buffer.from((await renderLeft(page)).buffer).equals(Buffer.from(dry.buffer))).toBeTruthy()
})

test('all local voices on a live step receive one identical Web Audio deadline',async({page})=>{
  await isolated(page)
  await press(page,'Clap step 1')
  await press(page,'Open hat step 1')
  await press(page,'Play')
  await expect.poll(()=>page.evaluate(()=>Number(document.body.dataset.hits??0))).toBeGreaterThanOrEqual(3)
  await press(page,'Stop')
  const starts=await page.evaluate(()=>document.body.dataset.starts!.split(',').slice(0,3).map(Number))
  expect(starts[0]).toBeGreaterThanOrEqual(0)
  expect(new Set(starts).size).toBe(1)
})

test('two simultaneous hits in a choke group render only the last voice', async({page})=>{
  await isolated(page)
  await press(page,'solo track 1')
  await press(page,'solo track 2')
  await page.getByLabel('Track Choke').press('ArrowRight')
  await press(page,'Mix track 2')
  await page.getByLabel('Track Choke').press('ArrowRight')
  await press(page,'Render')
  const paired=await renderLeft(page)
  await press(page,'solo track 1')
  const clap=await renderLeft(page)
  // The kick plays on beat 1. After it ends, the entire second beat
  // must be identical to the solo clap, even with both attacks enabled.
  const beat=Math.round(48000*60/126)
  expect(paired.subarray(0,beat).some(v=>v!==0)).toBeTruthy()
  const start=beat+2400
  expect(clap.subarray(start,beat*2).some(v=>v!==0)).toBeTruthy()
  expect(Buffer.from(paired.slice(start,beat*2).buffer).equals(Buffer.from(clap.slice(start,beat*2).buffer))).toBeTruthy()
})

test('Night shift loads six local pads, plays with no MIDI sends, bounces and restores the previous pattern',async({page})=>{
  await isolated(page)
  await press(page,'Connect MIDI')
  await press(page,'Library')
  await press(page,'Open Night shift')
  await expect(page.getByText(/Night shift loaded/)).toBeVisible()
  await expect(button(page,'Mix track 6')).toContainText('Round bass')
  await expect(page.locator('.source-badge svg')).toHaveCount(6)
  await press(page,'Pad input')
  await expect(button(page,'Pad input')).toHaveAttribute('aria-pressed','true')
  for(const [n,name] of ['Sub pulse','Dry clap','Silver hat','Tight hat','Wood block','Round bass'].entries()) {
    await page.evaluate(note=>{window.device.receive([144,note,100]);window.device.receive([128,note,0])},39+n)
    await expect(page.locator('.last-pad')).toContainText(name+' · Local trigger')
  }
  await press(page,'Play')
  await expect.poll(()=>page.evaluate(()=>Number(document.body.dataset.hits))).toBeGreaterThanOrEqual(10)
  await press(page,'Stop')
  expect(await page.evaluate(()=>window.device.sent)).toHaveLength(0)
  const project=await download(page,'Export project')
  await press(page,'Render')
  const file=await download(page,'Render stereo WAV')
  const chunks:Buffer[]=[]
  for await(const chunk of await file.createReadStream()) chunks.push(chunk)
  const mix=readWave(Uint8Array.from(Buffer.concat(chunks)).buffer)
  expect(mix.channels.length).toBe(2)
  expect(mix.channels[0].length).toBe(Math.round(48000*960/126))
  expect(mix.channels[0].some(x=>Math.abs(x)>.1)).toBeTruthy()
  if(process.env.KO_BASS_MIX) {
    await project.saveAs('private/night-shift-bass.kostudio')
    await file.saveAs('private/night-shift-bass.wav')
  }
  await press(page,'Undo')
  await expect(page.getByLabel('Pattern name')).toHaveValue('Classic house')
  await expect(page.locator('.source-badge svg')).toHaveCount(0)
})

test('manual ZIP contains Night shift samples, assignments and all four bars without any MIDI',async({page})=>{
  await isolated(page)
  await press(page,'Library')
  await press(page,'Export manual ZIP')
  await expect(page.locator('.kit-library')).toContainText('Assign a local sample')
  await press(page,'Open Night shift')
  await expect(page.locator('.kit-library')).toContainText('Night shift loaded')
  const [zip]=await Promise.all([page.waitForEvent('download'),press(page,'Export manual ZIP')])
  const chunks:Buffer[]=[]
  for await(const part of await zip.createReadStream()) chunks.push(part)
  const archive=await directory(new Blob([Buffer.concat(chunks)]))
  const read=(key:string)=>archive.read(key,1048576,new AbortController().signal)
  const text=async(key:string)=>new TextDecoder().decode(await read(key))
  const manifest=JSON.parse(await text('manifest.json'))
  expect(manifest.samples).toHaveLength(6)
  expect(manifest.bpm).toBe(126)
  expect(manifest.swingPercent).toBe(54)
  expect(manifest.rows[5].settings.tone.drive).toBe(9)
  expect(await text('pattern.txt')).toContain('Bar 4')
  expect(await text('README.txt')).toContain('Round bass')
  for(const [i,s] of manifest.samples.entries()) {
    expect(s.pad).toBe('A'+(i+1))
    const wav=readWave((await read(s.file)).buffer as ArrayBuffer)
    expect(wav.rate).toBe(46875)
    expect(wav.channels[0].length).toBe(s.frames)
  }
  expect(await page.evaluate(()=>window.device.sent)).toEqual([])
  if(process.env.KO_SAVE_REFERENCE) await zip.saveAs('private/night-shift-manual.zip')
})

test('hat and percussion go from the designer to WAVs, sequenced pads, a saved kit and manual export',async({page})=>{
  await isolated(page)
  await press(page,'Samples')
  await page.locator('.synth summary').click()
  for(const [voice,id,frames] of [['Hi-hat',39,5760],['Perc',40,11520]] as const) {
    await page.locator('.synth').getByRole('button',{name:voice,exact:true}).click()
    await press(page,'Create sound')
    await expect(page.getByLabel('Sample name')).toHaveValue(new RegExp('^'+voice+' '))
    const [wav]=await Promise.all([page.waitForEvent('download'),press(page,'Export WAV')])
    const chunks:Buffer[]=[]
    for await(const part of await wav.createReadStream()) chunks.push(part)
    expect(readWave(Uint8Array.from(Buffer.concat(chunks)).buffer).channels[0].length).toBe(frames)
    await page.getByLabel('Assign to pad').selectOption(String(id))
    await press(page,'Assign')
    await expect(page.getByText('Assigned '+voice,{exact:false})).toBeVisible()
  }
  await press(page,'Back to Studio')
  await press(page,'Library')
  await page.getByLabel('Kit name',{exact:true}).fill('Metal & wood')
  await press(page,'Save kit')
  await expect(page.locator('.kit-library')).toContainText('Saved kit')
  await press(page,'Load kit')
  await expect(page.locator('.kit-library')).toContainText('Applied Metal')
  await press(page,'Export manual ZIP')
  await expect(page.locator('.kit-library')).toContainText('2 WAVs')
  await press(page,'Library')
  await press(page,'Play')
  await expect.poll(()=>page.evaluate(()=>Number(document.body.dataset.hits??0))).toBeGreaterThanOrEqual(2)
  await press(page,'Stop')
  expect(await page.evaluate(()=>window.device.sent)).toEqual([])
})
