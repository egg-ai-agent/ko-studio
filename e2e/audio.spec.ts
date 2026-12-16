import { test, expect } from '@playwright/test'

test('a real Web Audio graph meters two synthetic channels, mutes and cleans up on device loss', async ({ page }) => {
  await page.addInitScript(() => {
    const events = new EventTarget()
    const devices = [
      {kind:'audioinput',label:'EP-133',deviceId:'ep',groupId:'te'},
      {kind:'audiooutput',label:'EP-133',deviceId:'out',groupId:'te'},
      {kind:'audiooutput',label:'Mac mini Speakers',deviceId:'mac',groupId:'mac'},
    ]
    Object.defineProperty(navigator, 'mediaDevices', { value:Object.assign(events, {
      enumerateDevices:async () => devices,
      getUserMedia:async () => {
        const source = new AudioContext()
        const dest = source.createMediaStreamDestination()
        const merger = source.createChannelMerger(2)
        for (const [channel, value] of [1,.1].entries()) {
          const tone = source.createConstantSource()
          tone.offset.value = value
          tone.connect(merger,0,channel)
          tone.start()
        }
        merger.connect(dest)
        const track = dest.stream.getAudioTracks()[0]
        Object.defineProperties(track,{
          label:{value:'EP-133'},getSettings:{value:() => ({deviceId:'ep',channelCount:2,sampleRate:48000})},
        })
        track.stop = () => { document.body.dataset.cleaned = 'yes'; void source.close() }
        return dest.stream
      },
    }) })
    // Replace the monitor destination with a disconnected bus. Never make test audio audible.
    const destination = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'destination')!
    Object.defineProperty(BaseAudioContext.prototype,'destination',{get() {
      if (this.silentBus) return this.silentBus
      return destination.get!.call(this)
    }})
    Object.defineProperty(AudioContext.prototype,'setSinkId',{value:async function (id:string) {
      if (id !== 'mac') throw Error('Unexpected speaker')
      this.silentBus = this.createGain()
    }})
  })
  await page.goto('/')
  await expect(page.getByLabel('Audio input')).toHaveValue('ep')
  await expect(page.getByLabel('Audio output')).toHaveValue('mac')
  await expect(page.locator('option[value=out]')).toBeDisabled()
  await page.getByRole('button',{name:'Monitor',exact:true}).click()
  await expect(page.getByText('2 ch · 48000 Hz')).toBeVisible()
  await expect(page.locator('.meters i').first()).toHaveClass(/clip/)
  await expect(page.locator('.meters i').last()).not.toHaveClass(/clip/)
  await expect(page.locator('.meters i').last()).toHaveAttribute('style',/--level: 66/)
  await page.getByRole('button',{name:'Mute',exact:true}).click()
  await expect(page.getByRole('button',{name:'Unmute'})).toBeVisible()
  await page.evaluate(() => navigator.mediaDevices.dispatchEvent(new Event('devicechange')))
  await expect(page.locator('body')).toHaveAttribute('data-cleaned','yes')
  await expect(page.getByRole('alert')).toContainText('restart')
})
