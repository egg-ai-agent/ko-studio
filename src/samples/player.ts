import type { Sound } from './wave.ts'

// A single voice. Editing, hiding or changing clips invalidates pending resumes.
export class SamplePlayer {
  private context?: AudioContext
  private voice?: AudioBufferSourceNode
  private started = 0
  private generation = 0

  async play(sound:Sound, loop:boolean, done:()=>void) {
    this.stop()
    const token = this.generation
    const ctx = this.context ??= new AudioContext({latencyHint:'interactive'})
    await ctx.resume()
    if (token !== this.generation) return
    const buffer = ctx.createBuffer(sound.channels.length,sound.channels[0].length,sound.rate)
    sound.channels.forEach((samples,index)=>buffer.getChannelData(index).set(samples))
    const voice = ctx.createBufferSource()
    const level = ctx.createGain()
    level.gain.value = .15
    voice.buffer = buffer
    voice.loop = loop
    voice.connect(level).connect(ctx.destination)
    voice.onended = () => {
      voice.disconnect()
      level.disconnect()
      if (this.voice === voice) {
        this.voice = undefined
        done()
      }
    }
    this.voice = voice
    this.started = ctx.currentTime
    voice.start()
  }

  position() {
    const buffer = this.voice?.buffer
    if (!buffer || !this.context) return 0
    const elapsed = Math.max(0,this.context.currentTime-this.started)
    return (this.voice?.loop ? elapsed%buffer.duration : Math.min(buffer.duration,elapsed))*buffer.sampleRate
  }

  stop() {
    this.generation++
    this.voice?.stop()
    this.voice?.disconnect()
    this.voice = undefined
  }

  close() {
    this.stop()
    void this.context?.close()
    this.context = undefined
  }
}
