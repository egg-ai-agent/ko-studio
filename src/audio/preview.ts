import type { Voice } from '../sequencer/pattern.ts'

// Small original percussion voices. Independent of the USB monitor and its meters.
export class Preview {
  private ctx?: AudioContext
  private noise?: AudioBuffer
  private nodes = new Set<AudioScheduledSourceNode>()
  async ready() {
    const ctx = this.ctx ??= new AudioContext({latencyHint:'interactive'})
    if (!this.noise) {
      this.noise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * .5), ctx.sampleRate)
      const data = this.noise.getChannelData(0)
      for (let i = 0; i < data.length; i++) data[i] = Math.random()*2-1
    }
    await ctx.resume()
  }

  hit(voice: Voice | 'Click' | 'Accent', velocity: number, at: number, gate: number) {
    const ctx = this.ctx
    if (!ctx || !this.noise) return
    const start = ctx.currentTime + Math.max(0, at-performance.now()) / 1000
    const drum = voice === 'Kick' || voice === 'Tom'
    const click = voice === 'Click' || voice === 'Accent'
    const gain = ctx.createGain()
    const length = Math.min(gate/1000, drum ? .33 : click ? .035 :
      voice === 'Open hat' ? .36 : voice === 'Clap' ? .16 : .065)
    const amp = velocity/127 * (drum ? .23 : click ? .07 : .14)
    gain.gain.setValueAtTime(.0001,start)
    gain.gain.exponentialRampToValueAtTime(amp,start+.001)
    if (voice === 'Clap' && length > .035) {
      gain.gain.exponentialRampToValueAtTime(.005,start+.015)
      gain.gain.exponentialRampToValueAtTime(amp,start+.022)
    }
    gain.gain.exponentialRampToValueAtTime(.0001,start+Math.max(length,.005))
    gain.connect(ctx.destination)
    let source: AudioScheduledSourceNode
    if (drum || click) {
      const osc = ctx.createOscillator()
      osc.frequency.setValueAtTime(drum ? 175 : voice === 'Accent' ? 1600 : 950, start)
      if (drum) osc.frequency.exponentialRampToValueAtTime(voice === 'Kick' ? 48 : 99,start+.045)
      osc.connect(gain)
      source = osc
    } else {
      const buffer = ctx.createBufferSource()
      buffer.buffer = this.noise
      const filter = ctx.createBiquadFilter()
      filter.type = voice.endsWith('hat') ? 'highpass' : 'bandpass'
      filter.frequency.value = voice.endsWith('hat') ? 7000 : voice === 'Clap' ? 1350 : 540
      buffer.connect(filter).connect(gain)
      source = buffer
    }
    this.nodes.add(source)
    source.onended = () => { this.nodes.delete(source); source.disconnect(); gain.disconnect() }
    source.start(start)
    source.stop(start+length+.01)
  }
  stop() {
    for (const node of this.nodes) { node.stop(); node.disconnect() }
    this.nodes.clear()
  }
  close() {
    this.stop()
    void this.ctx?.close()
    this.ctx = this.noise = undefined
  }
}
